# Replit Development Branch Setup

## Current Status ✅
- FlipCard functionality implemented and working
- Backend API routes established (/api/flashcards)
- Authentication system functional
- Database integration complete

## GitHub Repository Integration

### Repository Information
- **Main Repository**: https://github.com/mizukage07/learnx-adaptive-learning-platform
- **Current Branch**: replit-dev (to be created)
- **Strategy**: Use replit-dev for active development, merge stable features to main

### Branch Setup Instructions

1. **Connect to Existing Repository**
   ```bash
   # In Replit Shell or via Git pane
   git remote add origin https://github.com/mizukage07/learnx-adaptive-learning-platform.git
   git fetch origin
   git checkout -b replit-dev
   git push -u origin replit-dev
   ```

2. **Alternative: Use Replit Git Pane**
   - Open Tools → Git in Replit
   - Click "Connect to GitHub"
   - Select existing repository: learnx-adaptive-learning-platform
   - Create new branch: replit-dev
   - Set as default development branch

### Development Workflow

**Daily Workflow:**
1. Make changes in Replit
2. Test functionality
3. Commit via Git pane with descriptive messages
4. Push to replit-dev branch

**Feature Integration:**
1. Develop features in replit-dev
2. Test thoroughly in Replit environment
3. Create PR from replit-dev to main when stable
4. Deploy main branch to production

### Current Code Status

**✅ Working Features:**
- Flashcard creation and saving
- Interactive FlipCard components (question → input → answer reveal)
- User authentication and session management
- Backend API integration
- Database persistence

**🔧 To Address:**
- Data fetching optimization (architect recommendations)
- Progress tracking for learning analytics
- Delete functionality for flashcards
- Difficulty adjustment persistence

### Environment Configuration

**Development Environment:**
- Frontend: Vite dev server (port 5000)
- Backend: Express server (port 3001)
- Database: PostgreSQL (Neon)
- Authentication: Session-based with Bearer tokens

**Replit-Specific Optimizations:**
- Hot module replacement enabled
- Debug logging active
- Development database configuration
- CORS configured for Replit domains

## Next Development Priorities

1. **Fix Data Integration** (architect identified)
   - Ensure consistent API response handling
   - Add proper error boundaries
   - Implement loading states

2. **Add Progress Tracking**
   - Record user answers and attempts
   - Calculate learning progress metrics
   - Store session data for analytics

3. **Enhance UX**
   - Add success/failure feedback
   - Implement streak tracking
   - Add difficulty progression

4. **Testing Infrastructure**
   - Add data-testid attributes
   - Set up automated testing
   - Create integration tests

## Collaboration Guidelines

- **Main Branch**: Production-ready code only
- **Replit-Dev Branch**: Active development and experimentation
- **Feature Branches**: Specific feature development (if needed)
- **Commit Messages**: Use conventional format (feat:, fix:, docs:, etc.)

## Repository Structure
```
/
├── client/src/          # Frontend React components
├── server/              # Backend Express API
├── shared/              # Shared types and schemas
├── attached_assets/     # Static assets
└── docs/               # Documentation (this file)
```