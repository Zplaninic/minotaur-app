import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import { prisma, type Db } from "../db/client.js";
import { AppError } from "../errors.js";
import { systemActor, type Actor } from "../services/audit.js";

export type Options = Record<string, string | undefined>;

// Shared frame for the backend commands: parses --options, runs the command,
// prints a readable error, and always closes the database connection.
export const runCommand = async (
  usage: string,
  options: ParseArgsOptionsConfig,
  command: (db: Db, values: Options) => Promise<string>,
): Promise<void> => {
  try {
    const { values } = parseArgs({ options, strict: true });
    console.log(await command(prisma, values as Options));
  } catch (error) {
    const message = error instanceof AppError || error instanceof Error ? error.message : String(error);
    console.error(`${message}\n\nUsage: ${usage}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

// The system acting in a member's org. Commands name a member by id, from any org.
export const systemActorForMember = async (db: Db, memberId: number): Promise<Actor> => {
  const member = await db.member.findUnique({ where: { id: memberId }, select: { orgId: true } });
  if (!member) {
    throw new AppError("NOT_FOUND", 404, "Member not found");
  }
  return systemActor(member.orgId);
};

// The system acting in a user's org.
export const systemActorForUser = async (db: Db, userId: number): Promise<Actor> => {
  const user = await db.user.findUnique({ where: { id: userId }, select: { orgId: true } });
  if (!user) {
    throw new AppError("NOT_FOUND", 404, "User not found");
  }
  return systemActor(user.orgId);
};

export const required = (values: Options, name: string): string => {
  const value = values[name];
  if (!value) {
    throw new Error(`--${name} is required`);
  }
  return value;
};

export const requiredId = (values: Options, name: string): number => {
  const value = Number(required(values, name));
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`--${name} must be a positive whole number`);
  }
  return value;
};
