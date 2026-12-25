import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  DATABASE_URL: z.url(),
  // The web app's origin. Requests that change data with a session cookie must come from it.
  WEB_ORIGIN: z.url(),
  // IANA time zone of the gym. Decides which day "today" is for attendance.
  GYM_TIME_ZONE: z
    .string()
    .min(1)
    .refine((zone) => Intl.supportedValuesOf("timeZone").includes(zone) || zone === "UTC")
    .default("Europe/Zagreb"),
  // Folder for uploaded files such as route photos. Relative paths start at
  // the backend's working directory.
  UPLOAD_DIR: z.string().min(1).default("uploads"),
  // Behind a reverse proxy, take the client address from X-Forwarded-For so
  // the login and signup limits count each client. Off without a proxy, where
  // clients could set that header themselves.
  TRUST_PROXY: z.stringbool().default(false),
});

export type Config = z.infer<typeof envSchema>;

export const loadConfig = (env: NodeJS.ProcessEnv): Config => {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Names only: the values may be secrets.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid environment variables: ${names.join(", ")}`);
  }
  return result.data;
};

export const config = loadConfig(process.env);
