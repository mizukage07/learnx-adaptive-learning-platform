import { Router } from 'express';
import { db } from '../db.js';
import { materials, materialChunks } from '../../shared/schema.js';
import { eq } from 'drizzle-orm';

const router = Router();

// Get all materials for a user
router.get('/', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const userMaterials = await db
      .select()
      .from(materials)
      .where(eq(materials.user_id, userId))
      .orderBy(materials.created_at);

    res.json(userMaterials);
  } catch (error) {
    console.error('Error fetching materials:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Get a specific material
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.userId;

    const material = await db
      .select()
      .from(materials)
      .where(eq(materials.id, id))
      .limit(1);

    if (!material.length) {
      return res.status(404).json({ error: 'Material not found' });
    }

    const materialData = material[0];
    if (materialData.user_id && materialData.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(materialData);
  } catch (error) {
    console.error('Error fetching material:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Create new material
router.post('/', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const materialData = { ...req.body, user_id: userId };
    
    const newMaterial = await db
      .insert(materials)
      .values(materialData)
      .returning();

    res.json(newMaterial[0]);
  } catch (error) {
    console.error('Error creating material:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Process material - equivalent to supabase/functions/process-material
router.post('/process', async (req, res) => {
  try {
    const { materialId, extractedText: clientExtractedText } = req.body;
    const userId = req.userId;

    if (!materialId) {
      return res.status(400).json({ error: 'Material ID is required' });
    }

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Get material details and verify ownership
    const material = await db
      .select()
      .from(materials)
      .where(eq(materials.id, materialId))
      .limit(1);

    if (!material.length) {
      return res.status(404).json({ error: 'Material not found' });
    }

    const materialData = material[0];

    // Verify the user owns this material (or it's anonymous and belongs to current session)
    if (materialData.user_id && materialData.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Use client-provided text or existing extracted text
    let extractedText = clientExtractedText || materialData.extracted_text || '';
    let wordCount = 0;

    if (extractedText) {
      wordCount = extractedText.split(/\s+/).filter(word => word.length > 0).length;
    }

    // Generate AI summary and key concepts
    const aiSummary = await generateAISummary(extractedText);
    const keyConcepts = await extractKeyConcepts(extractedText);

    // Update material with extracted content and ensure user association
    await db
      .update(materials)
      .set({
        extracted_text: extractedText,
        word_count: wordCount,
        ai_summary: aiSummary,
        key_concepts: keyConcepts,
        processing_status: 'completed',
        user_id: userId // Ensure the material is associated with the current user
      })
      .where(eq(materials.id, materialId));

    res.json({
      success: true,
      extractedText,
      wordCount,
      aiSummary,
      keyConcepts
    });

  } catch (error) {
    console.error('Error processing material:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

async function generateAISummary(text: string): Promise<string> {
  if (!text || text.trim().length < 50) {
    console.log('Text too short for summary generation');
    return '';
  }
  
  try {
    const openAIKey = process.env.OPENAI_API_KEY;
    if (!openAIKey) {
      console.error('OpenAI API key not configured');
      return '';
    }

    console.log(`Generating summary for text of length: ${text.length}`);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful assistant that creates concise, informative summaries of academic materials. Focus on key points, main concepts, and important details. Keep the summary under 200 words and make it engaging and easy to understand.'
          },
          {
            role: 'user',
            content: `Please create a comprehensive summary of the following text:\n\n${text.substring(0, 12000)}`
          }
        ],
        temperature: 0.3,
        max_tokens: 350
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error:', response.status, errorData);
      return '';
    }

    const data = await response.json();
    const summary = data.choices?.[0]?.message?.content || '';
    
    console.log(`Generated summary of length: ${summary.length}`);
    return summary;
  } catch (error) {
    console.error('Error generating AI summary:', error);
    return '';
  }
}

async function extractKeyConcepts(text: string): Promise<string[]> {
  if (!text || text.trim().length < 50) {
    console.log('Text too short for key concept extraction');
    return [];
  }
  
  try {
    const openAIKey = process.env.OPENAI_API_KEY;
    if (!openAIKey) {
      console.error('OpenAI API key not configured');
      return [];
    }

    console.log(`Extracting key concepts from text of length: ${text.length}`);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${openAIKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'Extract the most important key concepts, terms, and topics from the following text. Return exactly 8-12 concepts as a JSON array of strings. Focus on academic concepts, technical terms, main topics, and important ideas. Each concept should be 1-4 words maximum.'
          },
          {
            role: 'user',
            content: `Extract key concepts from this text:\n\n${text.substring(0, 8000)}`
          }
        ],
        temperature: 0.1,
        max_tokens: 300
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      console.error('OpenAI API error for concepts:', response.status, errorData);
      return [];
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || '[]';
    
    try {
      const concepts = JSON.parse(content);
      if (Array.isArray(concepts)) {
        const validConcepts = concepts
          .filter(concept => typeof concept === 'string' && concept.trim().length > 0)
          .map(concept => concept.trim())
          .slice(0, 12);
        
        console.log(`Extracted ${validConcepts.length} key concepts`);
        return validConcepts;
      }
    } catch (parseError) {
      console.log('JSON parse failed, trying manual extraction');
      // Fallback: extract concepts manually if JSON parsing fails
      const lines = content.split('\n')
        .map(line => line.replace(/^[•\-\*\d\.\[\]\"\']/g, '').trim())
        .filter(line => line.length > 0 && line.length < 50)
        .slice(0, 12);
      
      console.log(`Manually extracted ${lines.length} key concepts`);
      return lines;
    }
    
    return [];
  } catch (error) {
    console.error('Error extracting key concepts:', error);
    return [];
  }
}

export { router as materialRoutes };