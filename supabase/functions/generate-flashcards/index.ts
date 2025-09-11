// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import OpenAI from "npm:openai@4.56.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY")! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    if (req.method !== "POST") {
      return new Response("Method not allowed", { status: 405, headers: corsHeaders });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      return new Response("Missing auth token", { status: 401, headers: corsHeaders });
    }

    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = Deno.env.toObject();
    const admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes?.user) {
      return new Response("Invalid user token", { status: 401, headers: corsHeaders });
    }
    const userId = userRes.user.id;

    const { materialId, limit = 6 } = await req.json();
    if (!materialId) {
      return new Response("materialId required", { status: 400, headers: corsHeaders });
    }

    // Pull chunks for THIS user & material
    const { data: chunks, error: chunksErr } = await admin
      .from("material_chunks")
      .select("id, chunk_index, content")
      .eq("material_id", materialId)
      .eq("user_id", userId)
      .order("chunk_index");
    if (chunksErr) throw chunksErr;
    if (!chunks?.length) {
      return new Response(JSON.stringify({ ok: false, reason: "no_chunks" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const merged = chunks.slice(0, 20).map(c => c.content).join("\n\n");
    const sys = `You are a helpful tutor. Return STRICT JSON array:
[{"question_text":"...", "answer_text":"...", "difficulty":"easy|medium|hard"}]
Length: ${limit}. No prose.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      messages: [{ role: "system", content: sys }, { role: "user", content: merged }],
      response_format: { type: "json_object" }
    });

    const raw = completion.choices[0]?.message?.content ?? "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(raw); } catch {}
    const list: any[] =
      Array.isArray(parsed) ? parsed :
      Array.isArray(parsed?.items) ? parsed.items :
      Array.isArray(parsed?.questions) ? parsed.questions : [];

    if (!list.length) {
      return new Response(JSON.stringify({ ok: false, reason: "llm_empty" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    const rows = list.slice(0, limit).map((q, i) => ({
      user_id: userId,
      material_id: materialId,
      chunk_id: chunks[i % chunks.length]?.id ?? null,
      question_text: String(q.question_text ?? q.question ?? ""),
      answer_text: String(q.answer_text ?? q.answer ?? ""),
      difficulty: ["easy", "medium", "hard"].includes(String(q.difficulty)) ? q.difficulty : "medium",
      created_by: "ai"
    }));

    const { data: inserted, error: insertErr } =
      await admin.from("questions").insert(rows).select("*");
    if (insertErr) throw insertErr;

    return new Response(JSON.stringify({ ok: true, questions: inserted }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (e) {
    console.error("generate-flashcards error:", e);
    return new Response(JSON.stringify({ ok: false, error: String(e?.message ?? e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});