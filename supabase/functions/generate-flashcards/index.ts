import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.23.8/mod.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY")!;
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-4.1-2025-04-14";
const CORS_ORIGIN = Deno.env.get("CORS_ORIGIN") ?? "*";

const ReqBody = z.object({
  materialId: z.string().uuid(),
  subject: z.string(),
  learning_goals: z.array(z.string()).default([]),
  num_questions: z.number().int().min(1).max(20).default(8),
  start_level: z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5)]).default(1),
  mix_question_types: z.boolean().default(true),
  max_choices: z.number().int().min(2).max(6).default(4),
  allow_math: z.boolean().default(true),
  units_policy: z.string().default("SI only"),
  numeric_tolerance: z.number().min(0).max(10).default(1),
});

function cors(headers: Headers) {
  headers.set("Access-Control-Allow-Origin", CORS_ORIGIN);
  headers.set("Access-Control-Allow-Methods", "POST,OPTIONS");
  headers.set("Access-Control-Allow-Headers", "authorization, content-type, apikey");
}

Deno.serve(async (req) => {
  const headers = new Headers({ "content-type": "application/json" });
  cors(headers);
  if (req.method === "OPTIONS") return new Response(null, { headers });

  try {
    if (!OPENAI_API_KEY) {
      return new Response(JSON.stringify({ error: "Missing OPENAI_API_KEY" }), { status: 500, headers });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });

    const json = await req.json();
    const body = ReqBody.parse(json);

    // Load material + chunks
    const { data: material, error: mErr } = await supabase
      .from("materials").select("id,user_id,title,toc").eq("id", body.materialId).single();
    if (mErr || !material) throw new Error("Material not found");

    const { data: chunks, error: cErr } = await supabase
      .from("material_chunks")
      .select("chapter,section,page_range,content")
      .eq("material_id", body.materialId)
      .limit(2000);
    if (cErr) throw cErr;

    const materials_index = material.toc ?? [];
    const materials_content = (chunks ?? [])
      .map(ch => `[Chapter ${ch.chapter ?? "?"}, Section ${ch.section ?? "?"}, Pages ${ch.page_range ?? "?"}]\n${ch.content}`)
      .join("\n\n");

    if (!materials_content.trim()) {
      return new Response(JSON.stringify({
        error: "No material content to generate from (material_chunks empty)."
      }), { status: 422, headers });
    }

    // Minimal learner history (optional)
    const { data: history } = await supabase
      .from("learner_history")
      .select("*")
      .eq("material_id", body.materialId)
      .order("question_model_id", { ascending: false })
      .limit(50);

    // Build prompts
    const system = `
You are an expert educational content generator and grader for an adaptive flashcard app.
Use ONLY the provided materials. Always ground each item with {chapter,section,page?,quote_snippet}.
Return strict JSON, no prose.
    `.trim();

    const user = `
## Subject
${body.subject}

## Learning Goals
${body.learning_goals.map(s=>`- ${s}`).join("\n")}

## Materials index
${JSON.stringify(materials_index, null, 2)}

## Content
${materials_content}

## Generation Parameters
num_questions: ${body.num_questions}
start_difficulty_level: ${body.start_level}
mix_question_types: ${body.mix_question_types}
max_choices_per_mcq: ${body.max_choices}
allow_math: ${body.allow_math}
units_policy: "${body.units_policy}"
numeric_tolerance: ${body.numeric_tolerance}

## Learner History
${JSON.stringify(history ?? [])}

## Strict JSON Output Schema
{
  "session_meta": { "subject": string, "needs_more_context": boolean, "notes": string },
  "questions": [{
    "id": string, "difficulty_level": 1|2|3|4|5,
    "type": "multiple_choice"|"short_answer"|"numeric"|"true_false"|"cloze"|"case_based",
    "prompt": string, "choices": [string] | null,
    "answer_key": string | number | boolean | object,
    "concept_tags": [string],
    "grounding": {
      "chapter": string, "section": string, "page": string|null,
      "quote_snippet": string, "grounding_confidence": "high"|"medium"|"low"
    }
  }],
  "grading_function": {
    "spec": "pure data, no hidden chain-of-thought. Grade against answer_key.",
    "accept_alternates": true,
    "equivalence_rules": [
      "Ignore case and surrounding whitespace",
      "Accept common synonyms from the text",
      "Numeric: allow ±${body.numeric_tolerance}%",
      "Units required if units_policy demands it"
    ]
  }
}
    `.trim();

    // Call OpenAI (use fetch in Deno)
    const oai = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user }
        ]
      })
    });
    if (!oai.ok) {
      const text = await oai.text();
      throw new Error(`OpenAI error: ${oai.status} ${text}`);
    }
    const { choices } = await oai.json();
    const content = choices?.[0]?.message?.content ?? "{}";
    return new Response(content, { status: 200, headers });

  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers });
  }
});
