import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import OpenAI from "npm:openai@4.56.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const openai = new OpenAI({ apiKey: Deno.env.get("OPENAI_API_KEY")! });

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("[generate-flashcards] Function invoked");
    
    if (req.method !== "POST") {
      return new Response("Method not allowed", { 
        status: 405,
        headers: corsHeaders 
      });
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      console.log("[generate-flashcards] Missing auth token");
      return new Response("Missing auth token", { 
        status: 401,
        headers: corsHeaders 
      });
    }

    const { materialId, num_questions = 5 } = await req.json();
    console.log("[generate-flashcards] Request params:", { materialId, num_questions });

    if (!materialId) {
      return new Response(JSON.stringify({ error: "materialId required" }), { 
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    // Resolve user from the JWT
    const { data: userRes, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userRes.user) {
      console.error('User auth error:', userErr);
      return new Response(JSON.stringify({ error: "Invalid user token" }), { 
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    const userId = userRes.user.id;

    console.log("[generate-flashcards] User authenticated:", userId);
    console.log("[generate-flashcards] Generating questions for material:", materialId);

    // Pull chunks for this user/material
    const { data: chunks, error: chunksErr } = await admin
      .from("material_chunks")
      .select("id, chunk_index, content")
      .eq("material_id", materialId)
      .eq("user_id", userId)
      .order("chunk_index", { ascending: true });

    if (chunksErr) {
      console.error('Error fetching chunks:', chunksErr);
      throw new Error(`Failed to fetch chunks: ${chunksErr.message}`);
    }

    if (!chunks || chunks.length === 0) {
      console.log("[generate-flashcards] No chunks found for material:", materialId);
      return new Response(JSON.stringify({ 
        error: "No processed content found. Please process the material first.",
        session_meta: { needs_more_context: true, subject: "General" },
        questions: []
      }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[generate-flashcards] Found ${chunks.length} chunks, generating questions...`);

    // Concatenate content (limit to reasonable size for API)
    const merged = chunks.slice(0, 20).map(c => c.content).join("\n\n");

    const systemPrompt = `You are an expert educational AI that creates high-quality study questions from academic material.

Your response MUST be valid JSON in this exact format:
{
  "session_meta": {
    "subject": "detected subject area",
    "needs_more_context": false,
    "notes": "optional notes"
  },
  "questions": [
    {
      "id": "q1",
      "difficulty": 1,
      "qtype": "multiple_choice",
      "prompt": "Clear, specific question text",
      "choices": ["Option A", "Option B", "Option C", "Option D"],
      "answer_key": "Option A", 
      "concept_tags": ["tag1", "tag2"],
      "grounding": {
        "chapter": "1",
        "section": "1.1", 
        "page": null,
        "quote_snippet": "relevant quote from material",
        "grounding_confidence": "high"
      },
      "model_item_id": "q1"
    }
  ]
}

Question types: "multiple_choice", "short_answer", "true_false", "numeric"
Difficulty levels: 1-5 (1=easy, 5=advanced)
Generate exactly ${num_questions} questions with a mix of types and difficulties.`;

    const userPrompt = `Material content:\n${merged}\n\nGenerate ${num_questions} study questions from this material. Ensure questions test understanding, not memorization.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    const responseText = completion.choices[0]?.message?.content ?? "{}";
    console.log('OpenAI raw response:', responseText.substring(0, 500) + '...');
    
    let parsedResponse: any = {};
    try { 
      parsedResponse = JSON.parse(responseText);
    } catch (parseErr) {
      console.error('JSON parse error:', parseErr);
      console.error('Raw response:', responseText);
      throw new Error("Failed to parse AI response as JSON");
    }

    // Validate response structure
    if (!parsedResponse.questions || !Array.isArray(parsedResponse.questions)) {
      console.error('Invalid response structure:', parsedResponse);
      throw new Error("Invalid response format - no questions array");
    }

    if (parsedResponse.questions.length === 0) {
      console.error('No questions generated');
      throw new Error("AI generated no questions from the material");
    }

    console.log(`Successfully generated ${parsedResponse.questions.length} questions`);

    return new Response(JSON.stringify(parsedResponse), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error("generate-flashcards error:", error);
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    return new Response(JSON.stringify({ 
      error: errorMessage,
      session_meta: { needs_more_context: true, subject: "General" },
      questions: []
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});