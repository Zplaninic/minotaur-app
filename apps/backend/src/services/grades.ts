import { frenchGrade, type FrenchGrade } from "@repo/shared";
import { FrenchGrade as DbFrenchGrade } from "../generated/prisma/enums.js";

// The database names grades g6a, g6a_plus, ...: identifiers cannot hold "+".
export const toDbGrade = (grade: FrenchGrade): DbFrenchGrade =>
  DbFrenchGrade[`g${grade.replace("+", "_plus")}` as keyof typeof DbFrenchGrade];
export const fromDbGrade = (grade: DbFrenchGrade): FrenchGrade => frenchGrade.parse(grade.slice(1).replace("_plus", "+"));
