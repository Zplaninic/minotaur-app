import type { FrenchGrade } from "@repo/shared";

// "6a–6b", or the one grade of a single-grade band.
export const gradeRange = (band: { gradeFrom: FrenchGrade; gradeTo: FrenchGrade }): string =>
  band.gradeFrom === band.gradeTo ? band.gradeFrom : `${band.gradeFrom}–${band.gradeTo}`;
