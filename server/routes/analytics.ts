import { Router } from 'express';
import { db } from '../db.js';
import { attempts, questions, materials, cards } from '../../shared/schema.js';
import { eq, count, avg, sql, desc, and, gte } from 'drizzle-orm';

const router = Router();

// Get user analytics overview
router.get('/overview', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Total questions attempted
    const totalAttempts = await db
      .select({ count: count() })
      .from(attempts)
      .where(eq(attempts.user_id, userId));

    // Correct answers
    const correctAttempts = await db
      .select({ count: count() })
      .from(attempts)
      .where(and(eq(attempts.user_id, userId), eq(attempts.is_correct, true)));

    // Total materials
    const totalMaterials = await db
      .select({ count: count() })
      .from(materials)
      .where(eq(materials.user_id, userId));

    // Manual flashcards created
    const manualCards = await db
      .select({ count: count() })
      .from(cards)
      .where(eq(cards.user_id, userId));

    // AI questions generated
    const aiQuestions = await db
      .select({ count: count() })
      .from(questions)
      .where(eq(questions.user_id, userId));

    const accuracy = totalAttempts[0].count > 0 
      ? Math.round((correctAttempts[0].count / totalAttempts[0].count) * 100)
      : 0;

    res.json({
      totalAttempts: totalAttempts[0].count,
      correctAttempts: correctAttempts[0].count,
      accuracy,
      totalMaterials: totalMaterials[0].count,
      manualCards: manualCards[0].count,
      aiQuestions: aiQuestions[0].count
    });

  } catch (error) {
    console.error('Error fetching analytics overview:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Get daily progress for the last 30 days
router.get('/daily-progress', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dailyStats = await db
      .select({
        date: sql<string>`DATE(${attempts.created_at})`,
        totalAttempts: count(),
        correctAttempts: sql<number>`SUM(CASE WHEN ${attempts.is_correct} = true THEN 1 ELSE 0 END)`
      })
      .from(attempts)
      .where(and(
        eq(attempts.user_id, userId),
        gte(attempts.created_at, thirtyDaysAgo)
      ))
      .groupBy(sql`DATE(${attempts.created_at})`)
      .orderBy(sql`DATE(${attempts.created_at})`);

    const formattedStats = dailyStats.map(stat => ({
      date: stat.date,
      totalAttempts: stat.totalAttempts,
      correctAttempts: Number(stat.correctAttempts),
      accuracy: stat.totalAttempts > 0 
        ? Math.round((Number(stat.correctAttempts) / stat.totalAttempts) * 100) 
        : 0
    }));

    res.json(formattedStats);

  } catch (error) {
    console.error('Error fetching daily progress:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Get performance by subject/course
router.get('/subject-performance', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Manual flashcard performance - skip for now since cards table structure needs clarification
    const manualPerformance: { subject: string; course: string; totalAttempts: number; accuracy: number }[] = [];

    // Performance on AI questions by material title (since materials don't have subject/course)
    const aiPerformance = await db
      .select({
        subject: materials.title,
        course: sql<string>`'AI Generated'`,
        totalAttempts: count(),
        accuracy: sql<number>`ROUND(AVG(CASE WHEN ${attempts.is_correct} = true THEN 100.0 ELSE 0.0 END), 1)`
      })
      .from(materials)
      .leftJoin(questions, eq(materials.id, questions.material_id))
      .leftJoin(attempts, eq(questions.id, attempts.question_id))
      .where(eq(materials.user_id, userId))
      .groupBy(materials.title)
      .having(sql`COUNT(${attempts.id}) > 0`);

    res.json({
      manual: manualPerformance,
      ai: aiPerformance
    });

  } catch (error) {
    console.error('Error fetching subject performance:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Get study streak information
router.get('/study-streak', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Get distinct study days in the last 100 days
    const hundredDaysAgo = new Date();
    hundredDaysAgo.setDate(hundredDaysAgo.getDate() - 100);

    const studyDays = await db
      .selectDistinct({
        date: sql<string>`DATE(${attempts.created_at})`
      })
      .from(attempts)
      .where(and(
        eq(attempts.user_id, userId),
        gte(attempts.created_at, hundredDaysAgo)
      ))
      .orderBy(sql`DATE(${attempts.created_at}) DESC`);

    // Calculate current streak
    let currentStreak = 0;
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    if (studyDays.length > 0) {
      const sortedDates = studyDays.map(d => d.date).sort().reverse();
      
      // Check if studied today or yesterday
      let startIndex = 0;
      if (sortedDates[0] === today) {
        currentStreak = 1;
        startIndex = 1;
      } else if (sortedDates[0] === yesterdayStr) {
        currentStreak = 1;
        startIndex = 1;
      }

      // Count consecutive days
      for (let i = startIndex; i < sortedDates.length; i++) {
        const currentDate = new Date(sortedDates[i]);
        const expectedDate = new Date();
        expectedDate.setDate(expectedDate.getDate() - (i + (startIndex === 0 ? 1 : 0)));
        
        if (currentDate.toISOString().split('T')[0] === expectedDate.toISOString().split('T')[0]) {
          currentStreak++;
        } else {
          break;
        }
      }
    }

    // Calculate longest streak
    let longestStreak = 0;
    let tempStreak = 0;
    const allDates = studyDays.map(d => new Date(d.date)).sort((a, b) => a.getTime() - b.getTime());
    
    for (let i = 0; i < allDates.length; i++) {
      if (i === 0) {
        tempStreak = 1;
      } else {
        const dayDiff = Math.floor((allDates[i].getTime() - allDates[i-1].getTime()) / (1000 * 60 * 60 * 24));
        if (dayDiff === 1) {
          tempStreak++;
        } else {
          longestStreak = Math.max(longestStreak, tempStreak);
          tempStreak = 1;
        }
      }
    }
    longestStreak = Math.max(longestStreak, tempStreak);

    res.json({
      currentStreak,
      longestStreak,
      totalStudyDays: studyDays.length,
      studiedToday: studyDays.length > 0 && studyDays[0].date === today
    });

  } catch (error) {
    console.error('Error fetching study streak:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

// Get recent activity
router.get('/recent-activity', async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const recentAttempts = await db
      .select({
        id: attempts.id,
        created_at: attempts.created_at,
        is_correct: attempts.is_correct,
        question_text: questions.question_text,
        difficulty: questions.difficulty,
        material_title: materials.title
      })
      .from(attempts)
      .leftJoin(questions, eq(attempts.question_id, questions.id))
      .leftJoin(materials, eq(questions.material_id, materials.id))
      .where(eq(attempts.user_id, userId))
      .orderBy(desc(attempts.created_at))
      .limit(10);

    res.json(recentAttempts);

  } catch (error) {
    console.error('Error fetching recent activity:', error);
    res.status(500).json({ error: (error as Error).message });
  }
});

export { router as analyticsRoutes };