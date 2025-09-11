// deno-lint-ignore-file no-explicit-any
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import OpenAI from "npm:openai@4.56.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY")! });

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
});

serve(async (req) => {
  const headers = cors(req.headers.get("origin"));

  if (req.method === "OPTIONS") return new Response("ok", { headers });

  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), { status: 405, headers });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return new Response(JSON.stringify({ ok: false, error: "Missing auth token" }), { status: 401, headers });

    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = Deno.env.toObject();
    const admin = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);

    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes?.user) {
      return new Response(JSON.stringify({ ok: false, error: "Invalid user token" }), { status: 401, headers });
    }
    const userId = userRes.user.id;

    const { materialId, limit = 6 } = await req.json();
    if (!materialId) {
      return new Response(JSON.stringify({ ok: false, error: "materialId required" }), { status: 400, headers });
    }

    // Pull chunks that belong to THIS user & material
    const { data: chunks, error: chunksErr } = await admin
      .from("material_chunks")
      .select("id, chunk_index, content")
      .eq("material_id", materialId)
      .eq("user_id", userId)
      .order("chunk_index", { ascending: true });

    console.log("[generate-flashcards] chunks:", chunks?.length ?? 0, "user:", userId, "material:", materialId);
    if (chunksErr) throw chunksErr;
    if (!chunks?.length) {
      return new Response(JSON.stringify({ ok: false, reason: "no_chunks" }), { status: 400, headers });
    }

    // Build prompt & force JSON OBJECT with an array field
    const merged = chunks.slice(0, 20).map(c => c.content).join("\n\n");
    const system = `Return STRICT JSON object with a 'questions' array.
Each item: {"question_text": "...", "answer_text": "...", "difficulty": "easy|medium|hard"}.
Exactly ${limit} items. No extra fields, no prose.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",            // keep stable/available; upgrade later if desired
      temperature: 0.3,
      messages: [
        { role: "system", content: system },
        { role: "user", content: merged },
      ],
      response_format: { type: "json_object" },
    });

    const raw = completion.choices[0]?.message?.content ?? "{}";
    let parsed: any = {};
    try { parsed = JSON.parse(raw); } catch { parsed = {}; }

    const list: any[] = Array.isArray(parsed?.questions) ? parsed.questions : [];
    console.log("[generate-flashcards] parsed questions:", list.length);

    if (!list.length) {
      return new Response(JSON.stringify({ ok: false, reason: "llm_empty" }), { status: 400, headers });
    }

    const rows = list.slice(0, limit).map((q, i) => ({
      user_id: userId,
      material_id: materialId,
      chunk_id: chunks[i % chunks.length]?.id ?? null,
      question_text: String(q.question_text ?? q.question ?? ""),
      answer_text: String(q.answer_text ?? q.answer ?? ""),
      difficulty: ["easy","medium","hard"].includes(String(q.difficulty)) ? String(q.difficulty) : "medium",
      created_by: "ai",
    }));

    const { data: inserted, error: insertErr } = await admin
      .from("questions")
      .insert(rows)
      .select("*");
    if (insertErr) throw insertErr;

    console.log("[generate-flashcards] inserted:", inserted?.length ?? 0);

    return new Response(JSON.stringify({ ok: true, questions: inserted }), { status: 200, headers });
  } catch (e: any) {
    console.error("generate-flashcards error:", e?.message || e);
    return new Response(JSON.stringify({ ok: false, error: String(e?.message || e) }), { status: 500, headers });
  }
});