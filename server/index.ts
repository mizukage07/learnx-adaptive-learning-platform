import express from 'express';
import cors from 'cors';
import { randomUUID } from 'crypto';
import { db } from './db.js';
import { materialRoutes } from './routes/materials.js';
import { flashcardRoutes } from './routes/flashcards.js';
import { speechRoutes } from './routes/speech.js';
import { gradingRoutes } from './routes/grading.js';

// Extend Express Request interface
declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

const app = express();
const port = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Simple session management middleware
app.use((req, res, next) => {
  const sessionId = req.headers['x-session-id'] || req.headers['authorization'];
  
  if (!sessionId) {
    // Generate a new session ID for anonymous users
    req.userId = `anon_${randomUUID()}`;
  } else {
    // For now, treat session ID as user ID (simplified auth)
    const sessionIdStr = Array.isArray(sessionId) ? sessionId[0] : sessionId;
    req.userId = sessionIdStr.replace('Bearer ', '');
  }
  
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api/materials', materialRoutes);
app.use('/api/flashcards', flashcardRoutes);
app.use('/api/speech', speechRoutes);
app.use('/api/grading', gradingRoutes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

export default app;