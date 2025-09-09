import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY")!;
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-4.1-2025-04-14";
const CORS_ORIGIN = Deno.env.get("CORS_ORIGIN") ?? "*";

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

function withCors(headers = new Headers()) {
  headers.set("Access-Control-Allow-Origin", CORS_ORIGIN);
  headers.set("Access-Control-Allow-Methods", "POST,OPTIONS");
  headers.set("Access-Control-Allow-Headers", "authorization, content-type, apikey");
  return headers;
}

Deno.serve(async (req) => {
  const headers = withCors(new Headers({ "content-type": "application/json" }));
  if (req.method === "OPTIONS") return new Response(null, { headers });

  try {
    if (!OPENAI_API_KEY) {
      return new Response(JSON.stringify({ error: "Missing OPENAI_API_KEY" }), { status: 500, headers });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } }
    });

    const body = await req.json();
    const { questionId, studentResponse } = body;

    // Load question
    const { data: q, error: qErr } = await supabase
      .from("questions").select("*").eq("id", questionId).single();
    if (qErr || !q) {
      return new Response(JSON.stringify({ error: "Question not found" }), { status: 404, headers });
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
    };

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
    `.trim();

    // Call OpenAI using fetch
    const oai = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt }
        ]
      })
    });

    if (!oai.ok) {
      const text = await oai.text();
      throw new Error(`OpenAI error: ${oai.status} ${text}`);
    }

    const { choices } = await oai.json();
    const parsed = JSON.parse(choices?.[0]?.message?.content ?? "{}");

    // Store attempt (use user_id from JWT if available, or question's user_id as fallback)
    const { data: attempt } = await supabase.from("attempts").insert({
      question_id: q.id,
      user_id: q.user_id, // Use question's user_id
      student_response: studentResponse,
      result: parsed.verdict,
      feedback_brief: parsed.feedback_brief,
      correct_answer: parsed.correct_answer,
      review_recommendation: parsed.review_recommendation
    }).select("*").single();

    return new Response(JSON.stringify({ grade: parsed, attempt }), { headers });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers });
  }
});