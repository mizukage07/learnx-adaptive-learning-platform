import express from 'express';
import cors from 'cors';
import { db } from './db.js';
import { materialRoutes } from './routes/materials.js';
import { flashcardRoutes } from './routes/flashcards.js';
import { speechRoutes } from './routes/speech.js';
import { gradingRoutes } from './routes/grading.js';

const app = express();
const port = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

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