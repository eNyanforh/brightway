import { z } from "zod";
import {
  groups,
  options,
  counts,
  dates,
} from "../../../../shared/competition.mjs";
const str = z
  .string()
  .trim()
  .max(2000)
  .regex(/^[^\x00-\x08\x0e-\x1f]*$/);
const fields = (keys, type) =>
  Object.fromEntries(keys.map((key) => [key, type.optional()]));
const count = z.number().int().min(1).max(1000000);
export const competitionDetails = z.strictObject({
  competition: z.strictObject({
    ...fields(Object.keys(Object.assign({}, ...Object.values(groups))), str),
    ...fields(Object.keys(counts), count),
    ...fields(Object.keys(dates), z.string().max(16)),
    ...Object.fromEntries(
      Object.entries(options).map(([key, list]) => [
        key,
        z.enum(list).default(list[0]),
      ]),
    ),
    website: z
      .union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)])
      .optional(),
    position: z.number().int().min(0).max(100).optional(),
    zone: z.string().min(1).max(80),
    participation: z.boolean().optional(),
    revisions: z.boolean().optional(),
    approval: z.boolean().default(false),
    rounds: z
      .array(
        z.strictObject({
          name: str.min(1).max(120),
          description: str,
          instructions: str,
          declaration: str.optional(),
          requiredFields: z.array(z.enum([
            "problem", "solution", "objectives", "impact", "method",
            "repository", "demo", "website", "portfolio", "video",
          ])).max(10).refine((keys) => new Set(keys).size === keys.length).optional(),
          deadline: z.string().length(16),
        }),
      )
      .max(12)
      .default([]),
  }),
});
export const distribution = {
  place: z
    .enum(["First", "Second", "Third", "Category", "Recognition", "General"])
    .optional(),
  rewards: count.optional(),
  category: str.max(120).optional(),
  sponsor: str.max(180).optional(),
  conditions: str.max(500).optional(),
  allocation: str.max(500).optional(),
};
