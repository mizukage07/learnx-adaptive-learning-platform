import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import OpenAI from 'https://esm.sh/openai@4.26.0'

const SYSTEM_PROMPT = `
You are an expert educational content grader for an adaptive flashcard app.
Grade responses fairly and provide constructive feedback.

Goals:
1) Grade against the answer_key provided in the question object
2) Provide brief, helpful feedback
3) If incorrect, show the correct answer
4) Recommend specific review materials (chapter, section, page)
5) Be encouraging but accurate

Return strict JSON format as specified.
`;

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
    const { questionId, studentResponse } = body

    // Load question
    const { data: q, error: qErr } = await supabase
      .from("questions").select("*").eq("id", questionId).single()
    if (qErr || !q) {
      return new Response(JSON.stringify({ error: "Question not found" }), { status: 404 })
    }

    // Compose question object for grading
    const questionObj = {
      id: q.model_item_id,
      difficulty_level: Number(q.difficulty),
      type: q.qtype,
      prompt: q.prompt,
      choices: q.choices,
      answer_key: q.answer_key,
      concept_tags: q.concept_tags,
      grounding: q.grounding
    }

    const userPrompt = `
Grade the following student response using ONLY the provided question object.

question_object:
${JSON.stringify(questionObj)}

student_response:
${studentResponse}

Return strict JSON:
{
  "question_id": string,
  "verdict": "correct"|"incorrect"|"partially_correct",
  "feedback_brief": string,
  "correct_answer": string|number|boolean|object,
  "review_recommendation": { "chapter": string, "section": string, "page": string|null },
  "grounding_echo": { "chapter": string, "section": string, "page": string|null }
}
    `.trim()

    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" }
    })

    const raw = response.choices[0].message.content!
    const parsed = JSON.parse(raw)

    // Store attempt
    const { data: attempt } = await supabase.from("attempts").insert({
      question_id: q.id,
      student_response: studentResponse,
      result: parsed.verdict,
      feedback_brief: parsed.feedback_brief,
      correct_answer: parsed.correct_answer,
      review_recommendation: parsed.review_recommendation
    }).select("*").single()

    return new Response(JSON.stringify({ grade: parsed, attempt }), {
      headers: { 'Content-Type': 'application/json' }
    })

  } catch (error) {
    console.error('Error:', error)
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }
})