import { z } from "zod";
import { id } from "./common.js";
import { orgResponse } from "./org.js";
import { email, personName } from "./person.js";
import { userRole } from "./user.js";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

// Rules for a new password. Logging in only checks that a password was given,
// so a later change of these rules never locks anyone out.
export const newPassword = z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH);

// "cookie" for the web app (httpOnly cookie), "token" for clients without cookies (bearer token).
export const sessionTransport = z.enum(["cookie", "token"]);
export type SessionTransport = z.infer<typeof sessionTransport>;

export const loginBody = z.object({
  email,
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  transport: sessionTransport.default("cookie"),
});
export type LoginBody = z.infer<typeof loginBody>;
export type LoginInput = z.input<typeof loginBody>;

// A new climber account, from the signup link the gym shares. The join code
// says which org it belongs to.
export const signupBody = z.object({
  joinCode: z.string().trim().toUpperCase().min(1).max(32),
  name: personName,
  surname: personName,
  email,
  password: newPassword,
  transport: sessionTransport.default("cookie"),
});
export type SignupBody = z.infer<typeof signupBody>;
export type SignupInput = z.input<typeof signupBody>;

// The logged-in user's own password. The current one is checked like at
// login, so a change of the rules never blocks it.
export const changePasswordBody = z.object({
  currentPassword: z.string().min(1).max(MAX_PASSWORD_LENGTH),
  newPassword,
});
export type ChangePasswordBody = z.infer<typeof changePasswordBody>;

export const meResponse = z.object({
  userId: id,
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  role: userRole,
  // The user's club. Everything the user sees and changes belongs to it.
  org: orgResponse,
});
export type MeResponse = z.infer<typeof meResponse>;

// Answers login and signup. token and expiresAt are only sent for the "token" transport.
export const loginResponse = z.object({
  me: meResponse,
  token: z.string().optional(),
  expiresAt: z.iso.datetime().optional(),
});
export type LoginResponse = z.infer<typeof loginResponse>;
