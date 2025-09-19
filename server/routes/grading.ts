import { Router } from 'express';
import { db } from '../db.js';
import { questions, attempts } from '../../shared/schema.js';
import { eq } from 'drizzle-orm';

const router = Router();

// Grade response - equivalent to supabase/functions/grade-response
router.post('/grade', async (req, res) => {
  try {
    const { questionId, studentResponse } = req.body;
    const userId = req.userId;

    if (!questionId) {
      return res.status(400).json({ error: 'questionId is required' });
    }

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Load question and verify ownership
    const question = await db
      .select()
      .from(questions)
      .where(eq(questions.id, questionId))
      .limit(1);

    if (!question.length) {
      return res.status(404).json({ error: 'Question not found' });
    }

    const q = question[0];

    // Verify the user owns this question (or it's anonymous and belongs to current session)
    if (q.user_id && q.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Compose question object for grading
    const questionObj = {
      id: q.id,
      difficulty_level: q.difficulty === 'easy' ? 1 : q.difficulty === 'medium' ? 2 : 3,
      type: 'short_answer',
      prompt: q.question_text,
      answer_key: q.answer_text
    };

    const openAIKey = process.env.OPENAI_API_KEY;
    if (!openAIKey) {
      return res.status(500).json({ error: 'Missing OPENAI_API_KEY' });
    }

    const systemPrompt = `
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

    // Call OpenAI
    const openAIModel = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    const isNewModel = /^gpt-5|^gpt-4\.1|^o3|^o4/.test(openAIModel);
    
    const payload: any = {
      model: openAIModel,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ]
    };
    
    if (isNewModel) {
      payload.max_completion_tokens = 300;
    } else {
      payload.max_tokens = 300;
      payload.temperature = 0.1;
    }

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${openAIKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`OpenAI error: ${response.status} ${text}`);
    }

    const { choices } = await response.json();
    const parsed = JSON.parse(choices?.[0]?.message?.content ?? "{}");

    // Store attempt
    const attempt = await db
      .insert(attempts)
      .values({
        question_id: q.id,
        user_id: userId,
        user_answer: studentResponse,
        student_response: studentResponse,
        is_correct: parsed.verdict === "correct",
        result: parsed.verdict,
        feedback: parsed.feedback_brief,
        feedback_brief: parsed.feedback_brief,
        correct_answer: JSON.stringify(parsed.correct_answer),
        review_recommendation: JSON.stringify(parsed.review_recommendation)
      })
      .returning();

    res.json({ grade: parsed, attempt: attempt[0] });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: String(error) });
  }
});

export { router as gradingRoutes };