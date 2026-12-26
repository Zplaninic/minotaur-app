import { z } from "zod";

// French grades from easiest to hardest, 3a to 9c. Boulders use the same scale.
// Mirrored by the Postgres enum french_grade.
export const FRENCH_GRADES = [
  "3", "3+", "4", "4+",
  "5a", "5b", "5c",
  "6a", "6a+", "6b", "6b+", "6c", "6c+",
  "7a", "7a+", "7b",
] as const;

export const frenchGrade = z.enum(FRENCH_GRADES);
export type FrenchGrade = z.infer<typeof frenchGrade>;

// The grades from `from` to `to`, both included. A missing end is open.
export const gradesBetween = (from?: FrenchGrade, to?: FrenchGrade): FrenchGrade[] => {
  const start = from === undefined ? 0 : FRENCH_GRADES.indexOf(from);
  const end = to === undefined ? FRENCH_GRADES.length - 1 : FRENCH_GRADES.indexOf(to);
  return FRENCH_GRADES.slice(start, end + 1);
};

// The climbers' grade for a route: the mean of their grades' places on the
// scale, rounded to the nearest grade. Null without any grade.
export const communityGrade = (grades: readonly FrenchGrade[]): FrenchGrade | null => {
  if (grades.length === 0) {
    return null;
  }
  const mean = grades.reduce((sum, grade) => sum + FRENCH_GRADES.indexOf(grade), 0) / grades.length;
  return FRENCH_GRADES[Math.round(mean)] ?? null;
};
