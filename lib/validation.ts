import { z } from "zod";

export const lessonStartSchema = z.object({
  mode: z.enum(["sr_to_hu", "hu_to_sr", "mixed"]).default("mixed")
});

export const lessonSubmitSchema = z.object({
  sessionId: z.string().uuid(),
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        selected: z.string()
      })
    )
    .min(1)
});

export const importPayloadSchema = z.object({
  source_code: z.string().min(2).max(5).default("sr"),
  target_code: z.string().min(2).max(5).default("hu"),
  lesson_title: z.string().min(1).max(120).default("Everyday Basics"),
  unit: z.number().int().positive().default(1),
  order_index: z.number().int().positive().default(1),
  lesson_word_weight: z.number().int().positive().default(1),
  assign_to_lesson: z.boolean().default(true),
  entries: z
    .array(
      z.object({
        source_lemma: z.string().min(1),
        target_lemma: z.string().min(1),
        pos: z.string().min(1).optional(),
        frequency_rank: z.number().int().positive().optional(),
        quality_status: z.enum(["draft", "reviewed", "approved"]).default("reviewed")
      })
    )
    .min(1)
    .max(500)
});

export const reviewSubmitSchema = z.object({
  items: z
    .array(
      z.object({
        vocabId: z.string().uuid(),
        selected: z.string().min(1)
      })
    )
    .min(1)
    .max(100)
});

export const lessonSplitSchema = z.object({
  source_lesson_id: z.string().uuid(),
  words_per_lesson: z.number().int().min(5).max(50).default(20),
  title_prefix: z.string().min(1).max(120).optional(),
  unit: z.number().int().positive().optional(),
  order_start: z.number().int().positive().optional(),
  lesson_word_weight: z.number().int().positive().default(1),
  remove_source_mappings: z.boolean().default(true)
});
