import { z } from "zod";

export const Grounding = z.object({
  chapter: z.string(),
  section: z.string(),
  page: z.string().nullable(),
  quote_snippet: z.string().max(200),
  grounding_confidence: z.enum(["high","medium","low"])
});

export const Question = z.object({
  id: z.string(), // model's question id
  difficulty_level: z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4),z.literal(5)]),
  type: z.enum(["multiple_choice","short_answer","numeric","true_false","cloze","case_based"]),
  prompt: z.string(),
  choices: z.array(z.string()).nullable(),
  answer_key: z.union([z.string(), z.number(), z.boolean(), z.record(z.string(), z.any())]),
  concept_tags: z.array(z.string()),
  grounding: Grounding
});

export const SessionMeta = z.object({
  subject: z.string(),
  needs_more_context: z.boolean(),
  notes: z.string().optional().default("")
});

export const GenerationJSON = z.object({
  session_meta: SessionMeta,
  questions: z.array(Question).min(1),
  grading_function: z.object({
    spec: z.string(),
    accept_alternates: z.boolean(),
    equivalence_rules: z.array(z.string())
  })
});

export const GradeResult = z.object({
  question_id: z.string(),
  verdict: z.enum(["correct","incorrect","partially_correct"]),
  feedback_brief: z.string(),
  correct_answer: z.union([z.string(), z.number(), z.boolean(), z.record(z.string(), z.any())]),
  review_recommendation: z.object({
    chapter: z.string(),
    section: z.string(),
    page: z.string().nullable()
  }),
  grounding_echo: z.object({
    chapter: z.string(),
    section: z.string(),
    page: z.string().nullable()
  })
});

export type TGenerationJSON = z.infer<typeof GenerationJSON>;
export type TQuestion = z.infer<typeof Question>;
export type TGradeResult = z.infer<typeof GradeResult>;