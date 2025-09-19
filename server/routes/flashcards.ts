import { Router } from 'express';
import { db } from '../db.js';
import { materialChunks, questions } from '../../shared/schema.js';
import { eq } from 'drizzle-orm';

const router = Router();

// Generate flashcards - equivalent to supabase/functions/generate-flashcards
router.post('/generate', async (req, res) => {
  try {
    // For now, we'll use a simple user ID approach until auth is properly migrated
    const { materialId, userId, limit = 6 } = req.body;
    
    if (!materialId) {
      return res.status(400).json({ ok: false, error: 'materialId required' });
    }

    if (!userId) {
      return res.status(400).json({ ok: false, error: 'userId required' });
    }

    // Pull chunks that belong to this material
    const chunks = await db
      .select({
        id: materialChunks.id,
        chunk_index: materialChunks.chunk_index,
        content: materialChunks.content
      })
      .from(materialChunks)
      .where(eq(materialChunks.material_id, materialId))
      .orderBy(materialChunks.chunk_index);

    console.log('[generate-flashcards] chunks:', chunks?.length ?? 0, 'user:', userId, 'material:', materialId);
    
    if (!chunks?.length) {
      return res.status(400).json({ ok: false, reason: 'no_chunks' });
    }

    // Build prompt & force JSON OBJECT with an array field
    const merged = chunks.slice(0, 20).map(c => c.content).join('\n\n');
    const system = `Return STRICT JSON object with a 'questions' array.
Each item: {"question_text": "...", "answer_text": "...", "difficulty": "easy|medium|hard"}.
Exactly ${limit} items. No extra fields, no prose.`;

    const openAIKey = process.env.OPENAI_API_KEY;
    if (!openAIKey) {
      return res.status(500).json({ ok: false, error: 'OpenAI API key not configured' });
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.3,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: merged },
        ],
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const completion = await response.json();
    const raw = completion.choices[0]?.message?.content ?? '{}';
    let parsed: any = {};
    try { 
      parsed = JSON.parse(raw); 
    } catch { 
      parsed = {}; 
    }

    const list: any[] = Array.isArray(parsed?.questions) ? parsed.questions : [];
    console.log('[generate-flashcards] parsed questions:', list.length);

    if (!list.length) {
      return res.status(400).json({ ok: false, reason: 'llm_empty' });
    }

    const rows = list.slice(0, limit).map((q, i) => ({
      user_id: userId,
      material_id: materialId,
      chunk_id: chunks[i % chunks.length]?.id ?? null,
      question_text: String(q.question_text ?? q.question ?? ''),
      answer_text: String(q.answer_text ?? q.answer ?? ''),
      difficulty: ['easy','medium','hard'].includes(String(q.difficulty)) ? String(q.difficulty) : 'medium',
      created_by: 'ai',
    }));

    const inserted = await db
      .insert(questions)
      .values(rows)
      .returning();

    console.log('[generate-flashcards] inserted:', inserted?.length ?? 0);

    res.json({ ok: true, questions: inserted });
  } catch (e: any) {
    console.error('generate-flashcards error:', e?.message || e);
    res.status(500).json({ ok: false, error: String(e?.message || e) });
  }
});

export { router as flashcardRoutes };