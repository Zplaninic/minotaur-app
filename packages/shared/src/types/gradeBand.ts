import { z } from "zod";
import { id } from "./common.js";
import { FRENCH_GRADES, frenchGrade, type FrenchGrade } from "./grade.js";

export const MAX_GRADE_BAND_NAME_LENGTH = 40;

// #rrggbb, stored and returned in lowercase.
export const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((hex) => hex.toLowerCase());

const gradeIndex = (grade: FrenchGrade): number => FRENCH_GRADES.indexOf(grade);

// A range of grades the gym marks with one color, both ends included.
export const createGradeBandBody = z
  .object({
    name: z.string().trim().min(1).max(MAX_GRADE_BAND_NAME_LENGTH),
    hex: hexColor,
    gradeFrom: frenchGrade,
    gradeTo: frenchGrade,
  })
  .refine((band) => gradeIndex(band.gradeFrom) <= gradeIndex(band.gradeTo), {
    path: ["gradeTo"],
    message: "The range ends below its start",
  });
export type CreateGradeBandBody = z.infer<typeof createGradeBandBody>;

// Replaces the whole band.
export const updateGradeBandBody = createGradeBandBody;
export type UpdateGradeBandBody = z.infer<typeof updateGradeBandBody>;

export const gradeBandResponse = z.object({
  id,
  name: z.string(),
  hex: z.string().regex(/^#[0-9a-f]{6}$/),
  gradeFrom: frenchGrade,
  gradeTo: frenchGrade,
});
export type GradeBandResponse = z.infer<typeof gradeBandResponse>;

// Easiest band first.
export const listGradeBandsResponse = z.object({
  items: z.array(gradeBandResponse),
});
export type ListGradeBandsResponse = z.infer<typeof listGradeBandsResponse>;

export const gradeBandParams = z.object({ id });
export type GradeBandParams = z.infer<typeof gradeBandParams>;

export const bandContains = (band: { gradeFrom: FrenchGrade; gradeTo: FrenchGrade }, grade: FrenchGrade): boolean =>
  gradeIndex(band.gradeFrom) <= gradeIndex(grade) && gradeIndex(grade) <= gradeIndex(band.gradeTo);

export const bandsOverlap = (
  a: { gradeFrom: FrenchGrade; gradeTo: FrenchGrade },
  b: { gradeFrom: FrenchGrade; gradeTo: FrenchGrade },
): boolean => gradeIndex(a.gradeFrom) <= gradeIndex(b.gradeTo) && gradeIndex(b.gradeFrom) <= gradeIndex(a.gradeTo);

// The band a grade falls in, or null when no band covers it.
export const gradeBandFor = <Band extends { gradeFrom: FrenchGrade; gradeTo: FrenchGrade }>(
  bands: readonly Band[],
  grade: FrenchGrade,
): Band | null => bands.find((band) => bandContains(band, grade)) ?? null;
