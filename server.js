import express from 'express';
import cors from 'cors';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { eq } from 'drizzle-orm';
import { pgTable, serial, text, timestamp, integer, varchar } from 'drizzle-orm/pg-core';
import OpenAI from 'openai';

// Define schema directly in JavaScript
const materials = pgTable('materials', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  contentType: varchar('content_type', { length: 50 }).default('text'),
  summary: text('summary'),
  userId: varchar('user_id', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow()
});

const flashcards = pgTable('flashcards', {
  id: serial('id').primaryKey(),
  materialId: integer('material_id').notNull(),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  userId: varchar('user_id', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow()
});

const app = express();
const PORT = process.env.PORT || 3001;

// Database setup
const sql = neon(process.env.DATABASE_URL);
const db = drizzle(sql);

// OpenAI setup
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Materials routes
app.get('/api/materials', async (req, res) => {
  try {
    const allMaterials = await db.select().from(materials);
    res.json(allMaterials);
  } catch (error) {
    console.error('Error fetching materials:', error);
    res.status(500).json({ error: 'Failed to fetch materials' });
  }
});

app.post('/api/materials', async (req, res) => {
  try {
    const { title, content, contentType } = req.body;
    
    // Generate summary using OpenAI
    let summary = '';
    try {
      const completion = await openai.chat.completions.create({
        model: "gpt-3.5-turbo",
        messages: [
          {
            role: "user",
            content: `Summarize this educational material in 2-3 sentences: ${content}`
          }
        ],
        max_tokens: 100
      });
      
      summary = completion.choices[0]?.message?.content || 'Summary could not be generated.';
    } catch (aiError) {
      console.warn('OpenAI summary generation failed:', aiError);
      summary = 'Summary not available.';
    }

    const [material] = await db.insert(materials).values({
      title,
      content,
      contentType: contentType || 'text',
      summary,
      userId: req.body.userId || 'anonymous'
    }).returning();

    res.json(material);
  } catch (error) {
    console.error('Error creating material:', error);
    res.status(500).json({ error: 'Failed to create material' });
  }
});

// Flashcards routes
app.get('/api/flashcards', async (req, res) => {
  try {
    const allFlashcards = await db.select().from(flashcards);
    res.json(allFlashcards);
  } catch (error) {
    console.error('Error fetching flashcards:', error);
    res.status(500).json({ error: 'Failed to fetch flashcards' });
  }
});

app.post('/api/materials/:id/flashcards', async (req, res) => {
  try {
    const materialId = parseInt(req.params.id);
    const { count = 5 } = req.body;

    // Get the material content
    const [material] = await db.select().from(materials).where(eq(materials.id, materialId));
    if (!material) {
      return res.status(404).json({ error: 'Material not found' });
    }

    // Generate flashcards using OpenAI
    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "user",
          content: `Create ${count} flashcards from this material: ${material.content}
          
          Format your response as a JSON array with objects containing "question" and "answer" fields.
          Make sure questions are clear and answers are concise but complete.`
        }
      ],
      max_tokens: 1000
    });

    let flashcardsData;
    try {
      flashcardsData = JSON.parse(completion.choices[0]?.message?.content || '[]');
    } catch (parseError) {
      // Fallback if OpenAI doesn't return valid JSON
      flashcardsData = [
        {
          question: "What is the main topic of this material?",
          answer: material.title
        }
      ];
    }

    // Insert flashcards into database
    const createdFlashcards = [];
    for (const card of flashcardsData) {
      const [flashcard] = await db.insert(flashcards).values({
        materialId,
        question: card.question,
        answer: card.answer,
        userId: material.userId
      }).returning();
      createdFlashcards.push(flashcard);
    }

    res.json(createdFlashcards);
  } catch (error) {
    console.error('Error generating flashcards:', error);
    res.status(500).json({ error: 'Failed to generate flashcards' });
  }
});

// Speech synthesis route
app.post('/api/speech/synthesize', async (req, res) => {
  try {
    const { text } = req.body;
    
    // For now, return a simple response since we don't have TTS setup
    res.json({ 
      success: true, 
      message: 'Speech synthesis would be implemented here',
      text 
    });
  } catch (error) {
    console.error('Error in speech synthesis:', error);
    res.status(500).json({ error: 'Failed to synthesize speech' });
  }
});

// Grading route
app.post('/api/grading/grade-answer', async (req, res) => {
  try {
    const { question, correctAnswer, userAnswer } = req.body;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        {
          role: "user",
          content: `Grade this answer and provide feedback:
          
          Question: ${question}
          Correct Answer: ${correctAnswer}
          User Answer: ${userAnswer}
          
          Please respond with a JSON object containing:
          - score: number (0-100)
          - feedback: string
          - isCorrect: boolean`
        }
      ],
      max_tokens: 200
    });

    let gradingResult;
    try {
      gradingResult = JSON.parse(completion.choices[0]?.message?.content || '{}');
    } catch (parseError) {
      // Fallback grading
      const isCorrect = userAnswer.toLowerCase().includes(correctAnswer.toLowerCase()) ||
                       correctAnswer.toLowerCase().includes(userAnswer.toLowerCase());
      gradingResult = {
        score: isCorrect ? 85 : 45,
        feedback: isCorrect ? "Good answer!" : "Consider reviewing the material.",
        isCorrect
      };
    }

    res.json(gradingResult);
  } catch (error) {
    console.error('Error grading answer:', error);
    res.status(500).json({ error: 'Failed to grade answer' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});