import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, timestamp, jsonb, integer, boolean, varchar, pgEnum, serial } from 'drizzle-orm/pg-core';

// Enums
export const difficultyLevel = pgEnum('difficulty_level', ['1', '2', '3', '4', '5']);
export const questionType = pgEnum('question_type', ['multiple_choice', 'short_answer', 'numeric', 'true_false', 'cloze', 'case_based']);
export const verdict = pgEnum('verdict', ['correct', 'incorrect', 'partially_correct']);

// Users table (assuming auth.users from Supabase)
export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: varchar('email', { length: 255 }),
  created_at: timestamp('created_at').defaultNow(),
});

// Materials table
export const materials = pgTable('materials', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title'),
  file_path: text('file_path'),
  file_type: text('file_type'),
  file_size: integer('file_size'),
  extracted_text: text('extracted_text'),
  word_count: integer('word_count'),
  ai_summary: text('ai_summary'),
  key_concepts: text('key_concepts').array(),
  processing_status: varchar('processing_status', { length: 50 }).default('pending'),
  conversion_status: varchar('conversion_status', { length: 50 }),
  converted_file_path: text('converted_file_path'),
  created_at: timestamp('created_at').defaultNow(),
});

// Material chunks table
export const materialChunks = pgTable('material_chunks', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  material_id: uuid('material_id').notNull().references(() => materials.id, { onDelete: 'cascade' }),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  chunk_index: integer('chunk_index'),
  chapter: text('chapter'),
  section: text('section'),
  page_range: text('page_range'),
  content: text('content').notNull(),
  created_at: timestamp('created_at').defaultNow(),
});

// Questions table
export const questions = pgTable('questions', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  material_id: uuid('material_id').notNull().references(() => materials.id, { onDelete: 'cascade' }),
  chunk_id: uuid('chunk_id').references(() => materialChunks.id),
  question_text: text('question_text').notNull(),
  answer_text: text('answer_text').notNull(),
  difficulty: varchar('difficulty', { length: 20 }).default('medium'),
  qtype: questionType('qtype').default('short_answer'),
  choices: jsonb('choices'),
  answer_key: jsonb('answer_key'),
  concept_tags: text('concept_tags').array().default(sql`'{}'`),
  grounding: jsonb('grounding'),
  model_item_id: varchar('model_item_id', { length: 255 }),
  created_by: varchar('created_by', { length: 50 }).default('user'),
  created_at: timestamp('created_at').defaultNow(),
});

// Attempts table
export const attempts = pgTable('attempts', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  question_id: uuid('question_id').notNull().references(() => questions.id, { onDelete: 'cascade' }),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  user_answer: text('user_answer'),
  student_response: text('student_response'),
  is_correct: boolean('is_correct'),
  result: verdict('result'),
  feedback: text('feedback'),
  feedback_brief: text('feedback_brief'),
  correct_answer: jsonb('correct_answer'),
  review_recommendation: jsonb('review_recommendation'),
  created_at: timestamp('created_at').defaultNow(),
});

// Cards table (manual flashcards) 
export const cards = pgTable('cards', {
  id: serial('id').primaryKey(),
  user_id: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  material_id: uuid('material_id').references(() => materials.id),
  question: text('question').notNull(),
  answer: text('answer').notNull(),
  subject: text('subject'),
  course: text('course'),
  created_at: timestamp('created_at').defaultNow(),
});