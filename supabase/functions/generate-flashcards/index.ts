import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import OpenAI from 'https://esm.sh/openai@4.26.0'

const SYSTEM_PROMPT = `
You are an expert educational content generator for an adaptive flashcard app.
Use ONLY the provided materials. If a fact isn't present, say so—do not invent content.

Goals:
1) Build flashcards that start easy and increase difficulty across Bloom's levels (1..5).
2) Adapt the next questions using learner_history.
3) For each question, include grounded citation {chapter, section, page?, quote_snippet}.
4) When grading, give verdict + brief feedback; if wrong, show correct answer and a review {chapter, section, page?}.
5) If materials are insufficient: needs_more_context=true.

Question types: multiple_choice, short_answer, numeric, true_false, cloze, case_based.
Guardrails: Always provide grounding; if not found, grounding_confidence="low" and prefer omission.
No chain-of-thought; student-facing copy must be concise.
`;

function buildUserPrompt(params: any) {
  return `
You are given educational material and a learner context. Generate adaptive flashcards.

## Subject
${params.subject}

## Learning Goals
${params.learning_goals.map((s: string) => `- ${s}`).join('\n')}

## Materials index (ground truth to cite)
${JSON.stringify(params.materials_index, null, 2)}

## Content (text you may quote)
${params.materials_content}

## Generation Parameters
num_questions: ${params.num_questions}
start_difficulty_level: ${params.start_level}
mix_question_types: ${params.mix_question_types}
max_choices_per_mcq: ${params.max_choices}
allow_math: ${params.allow_math}
units_policy: "${params.units_policy}"

## Learner History
${JSON.stringify(params.learner_history)}

## Strict JSON Output Schema
Return JSON ONLY with this shape:

{
  "session_meta": {
    "subject": string,
    "needs_more_context": boolean,
    "notes": string
  },
  "questions": [
    {
      "id": string,
      "difficulty_level": 1|2|3|4|5,
      "type": "multiple_choice"|"short_answer"|"numeric"|"true_false"|"cloze"|"case_based",
      "prompt": string,
      "choices": [string] | null,
      "answer_key": string | number | boolean | object,
      "concept_tags": [string],
      "grounding": {
        "chapter": string,
        "section": string,
        "page": string|null,
        "quote_snippet": string,
        "grounding_confidence": "high"|"medium"|"low"
      }
    }
  ],
  "grading_function": {
    "spec": "pure data, no hidden chain-of-thought. Grade against answer_key.",
    "accept_alternates": true,
    "equivalence_rules": [
      "Ignore case and surrounding whitespace",
      "Accept common synonyms from the text",
      "Numeric: allow ±${params.numeric_tolerance ?? 1}%",
      "Units required if units_policy demands it"
    ]
  }
}
  `.trim();
}

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  )

  const openai = new OpenAI({
    apiKey: Deno.env.get('OPENAI_API_KEY') ?? '',
  })

  try {
    const body = await req.json()
    const { materialId, subject, learning_goals = [], num_questions, start_level = 1, mix_question_types = true, max_choices = 4, allow_math = true, units_policy = "SI only", numeric_tolerance = 1 } = body

    // Load material
    const { data: material, error: mErr } = await supabase
      .from("materials").select("*").eq("id", materialId).single()
    if (mErr || !material) {
      return new Response(JSON.stringify({ error: "Material not found" }), { status: 404 })
    }

    // Load chunks
    const { data: chunks } = await supabase
      .from("material_chunks")
      .select("chapter,section,page_range,content")
      .eq("material_id", materialId)
      .limit(2000)

    // Learner history for adaptivity
    const { data: history } = await supabase
      .from("learner_history")
      .select("*")
      .eq("material_id", materialId)
      .order("question_model_id", { ascending: false })
      .limit(50)

    const materials_index = material.key_concepts ?? []
    const materials_content = chunks?.map(ch => {
      const header = `[Chapter ${ch.chapter ?? "?"}, Section ${ch.section ?? "?"}, Pages ${ch.page_range ?? "?"}]`
      return `${header}\n${ch.content}`
    }).join("\n\n") ?? material.extracted_text ?? ""

    // Call OpenAI
    const userPrompt = buildUserPrompt({
      subject,
      learning_goals,
      materials_index,
      materials_content,
      num_questions,
      start_level,
      mix_question_types,
      max_choices,
      allow_math,
      units_policy,
      learner_history: history ?? [],
      numeric_tolerance
    })

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" }
    })

    const raw = response.choices[0].message.content!
    const parsed = JSON.parse(raw)

    // Persist questions
    const rows = parsed.questions.map((q: any) => ({
      material_id: materialId,
      difficulty: String(q.difficulty_level),
      qtype: q.type,
      prompt: q.prompt,
      choices: q.choices,
      answer_key: q.answer_key,
      concept_tags: q.concept_tags,
      grounding: q.grounding,
      model_item_id: q.id
    }))

    const { data: inserted } = await supabase.from("questions").insert(rows).select("*")

    return new Response(JSON.stringify({
      session_meta: parsed.session_meta,
      questions: inserted
    }), {
      headers: { 'Content-Type': 'application/json' }
    })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }
})