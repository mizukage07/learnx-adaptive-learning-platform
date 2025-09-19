# LearnX - Adaptive Learning Platform

## Overview

LearnX is an adaptive flashcard system that transforms study materials into progressively complex questions to help users achieve deeper understanding. The platform processes uploaded documents (PDFs, Word docs) to extract content, generate AI-powered questions at multiple difficulty levels, and provides adaptive study sessions that adjust based on user performance.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript and Vite for fast development
- **UI Library**: Shadcn/ui components with Radix UI primitives for accessible, customizable interface
- **Styling**: Tailwind CSS with custom design tokens for consistent theming
- **State Management**: React Query (TanStack Query) for server state and React hooks for local state
- **Routing**: React Router for client-side navigation
- **File Processing**: PDF.js for PDF rendering and text extraction, Mammoth.js for Word document processing

### Backend Architecture  
- **Server**: Express.js with TypeScript for API endpoints
- **Database ORM**: Drizzle ORM for type-safe database operations
- **Session Management**: Simple in-memory session store with Bearer token authentication
- **File Storage**: Supabase Storage for uploaded materials with signed URL access
- **AI Integration**: OpenAI GPT models for content summarization, question generation, and answer grading

### Database Design
- **Materials**: Store uploaded documents with metadata, processing status, and extracted content
- **Material Chunks**: Text segments from processed materials for question generation
- **Questions**: AI-generated questions with difficulty levels, answer keys, and grounding information
- **Attempts**: User responses and grading results for adaptive learning progression
- **Learner History**: Track user performance and learning progression over time

### Authentication & Authorization
- **Primary**: Supabase Auth with email/password and OAuth providers (GitHub)
- **Fallback**: Anonymous/guest sessions for immediate access
- **Row Level Security**: Database policies ensure users can only access their own content

### Content Processing Pipeline
1. **Upload**: Files stored in Supabase Storage with metadata tracking
2. **Text Extraction**: PDF.js/Mammoth.js extract readable content from documents
3. **Chunking**: Large documents split into manageable segments for processing
4. **AI Analysis**: OpenAI models generate summaries, extract key concepts, and create questions
5. **Storage**: Processed content and generated questions stored with grounding information

### Adaptive Learning Algorithm
- **Difficulty Progression**: Questions start easy and increase complexity based on performance
- **Spaced Repetition**: Failed questions resurface with appropriate timing
- **Concept Mapping**: Track understanding across different topics and concepts
- **Performance Analytics**: Monitor learning velocity and identify knowledge gaps

## External Dependencies

### Core Services
- **Supabase**: Primary backend infrastructure providing database, authentication, and file storage
- **OpenAI API**: GPT models for content analysis, question generation, and intelligent grading
- **Neon Database**: PostgreSQL database hosting with serverless scaling

### Development Tools
- **Vite**: Fast build tool and development server with hot module replacement
- **TypeScript**: Type safety across frontend and backend code
- **ESLint**: Code linting and style enforcement
- **Drizzle Kit**: Database schema management and migrations

### UI & Styling
- **Tailwind CSS**: Utility-first CSS framework for responsive design
- **Radix UI**: Accessible component primitives for complex UI patterns
- **Lucide React**: Consistent icon library for interface elements

### Document Processing
- **PDF.js**: Client-side PDF rendering and text extraction capabilities
- **Mammoth.js**: Microsoft Word document processing and HTML conversion
- **Web Speech API**: Text-to-speech functionality for accessibility

### Production Deployment
- **Replit**: Development environment and potential hosting platform
- **Environment Variables**: Secure configuration management for API keys and database URLs
- **CORS**: Cross-origin resource sharing configuration for API access

## Development Branch Strategy

### Repository Information
- **Main Repository**: https://github.com/mizukage07/learnx-adaptive-learning-platform
- **Development Branch**: replit-dev (active development in Replit)
- **Production Branch**: main (stable releases)

### Workflow
1. All active development happens in `replit-dev` branch
2. Features tested and refined in Replit environment
3. Stable features merged to `main` for production deployment
4. Continuous integration via Replit's Git pane

## Recent Changes

### Latest Updates (September 19, 2025)
- **Flashcard UX Complete Overhaul**: Replaced static display with interactive FlipCard components
  - Flashcards now show only question first, require user input, then flip to reveal answer
  - Proper learning tool behavior instead of static reference cards
- **GitHub Repository Integration**: Set up repository and branch strategy
  - Established replit-dev branch for active development
  - Created comprehensive setup documentation

### Previous Fixes
- Fixed critical authentication and session management issues in Progress Dashboard using React Query and proper API integration
- Resolved database UUID compatibility issues by implementing proper UUID generation for user sessions
- Fixed flashcard creation/saving functionality by correcting table name mismatches and database schema issues
- Corrected API routing between frontend Supabase client and backend Express routes for flashcard operations