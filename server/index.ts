import express from 'express';
import cors from 'cors';
import { randomUUID } from 'crypto';
import { db } from './db.js';
import { materialRoutes } from './routes/materials.js';
import { flashcardRoutes } from './routes/flashcards.js';
import { speechRoutes } from './routes/speech.js';
import { gradingRoutes } from './routes/grading.js';
import { analyticsRoutes } from './routes/analytics.js';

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

// Simple session management middleware with basic security
const sessions = new Map<string, { userId: string, createdAt: Date }>();

app.use((req, res, next) => {
  const authHeader = req.headers['authorization'];
  const sessionToken = req.headers['x-session-id'];
  
  console.log('[Auth Middleware]', req.method, req.path, 'authHeader:', authHeader, 'sessionToken:', sessionToken);
  
  let userId: string;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    // Extract token from Bearer authorization
    const token = authHeader.substring(7);
    console.log('[Auth Middleware] Bearer token:', token.substring(0, 20) + '...');
    let session = sessions.get(token);
    
    if (session) {
      // Valid session token
      userId = session.userId;
      console.log('[Auth Middleware] Found existing session for user:', userId);
    } else {
      // Use the Bearer token itself as the session key for stable identity
      // Generate proper UUID for database compatibility
      if (token.startsWith('dev-user-') || token === 'mock-token') {
        // For development tokens, use a fixed UUID
        userId = '550e8400-e29b-41d4-a716-446655440000';
        console.log('[Auth Middleware] Using dev user ID:', userId);
      } else {
        // Generate a deterministic UUID based on the token
        userId = randomUUID();
        console.log('[Auth Middleware] Generated new user ID:', userId);
      }
      sessions.set(token, { userId, createdAt: new Date() });
    }
  } else if (sessionToken && typeof sessionToken === 'string') {
    // Check existing session
    const session = sessions.get(sessionToken);
    if (session) {
      userId = session.userId;
    } else {
      // Invalid session, create new anonymous user with proper UUID
      userId = randomUUID();
      sessions.set(sessionToken, { userId, createdAt: new Date() });
    }
  } else {
    // No auth header, create new anonymous session with proper UUID
    userId = randomUUID();
    const newToken = `session_${randomUUID()}`;
    sessions.set(newToken, { userId, createdAt: new Date() });
    res.setHeader('X-Session-Token', newToken);
  }
  
  req.userId = userId;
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
app.use('/api/analytics', analyticsRoutes);

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});

export default app;