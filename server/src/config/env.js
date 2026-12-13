import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed.length > 0 ? trimmed : null;
    }),
  DATA_DIR: z
    .string()
    .optional()
    .transform((value) => {
      const trimmed = value?.trim() ?? "";
      return trimmed.length > 0 ? trimmed : null;
    }),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(""),
  GOOGLE_REDIRECT_URI: z
    .string()
    .optional()
    .default("http://127.0.0.1:5173/api/v1/google/callback"),
  PUBLIC_ORIGIN: z.string().optional().default("http://127.0.0.1:5173"),
  ADMIN_TOKEN: z.string().optional().default(""),
  SALES_TOKEN: z.string().optional().default(""),
  REQUIRE_ADMIN: z.string().optional().default(""),
});

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse({
    NODE_ENV: env.NODE_ENV,
    HOST: env.HOST,
    PORT: env.PORT,
    DATABASE_URL: env.DATABASE_URL,
    DATA_DIR: env.DATA_DIR,
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: env.GOOGLE_REDIRECT_URI,
    PUBLIC_ORIGIN: env.PUBLIC_ORIGIN,
    ADMIN_TOKEN: env.ADMIN_TOKEN,
    SALES_TOKEN: env.SALES_TOKEN,
    REQUIRE_ADMIN: env.REQUIRE_ADMIN,
  });

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid configuration: ${details}`);
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    host: parsed.data.HOST,
    port: parsed.data.PORT,
    databaseUrl: parsed.data.DATABASE_URL,
    dataDir: parsed.data.DATA_DIR,
    googleClientId: parsed.data.GOOGLE_CLIENT_ID.trim(),
    googleClientSecret: parsed.data.GOOGLE_CLIENT_SECRET.trim(),
    googleRedirectUri: parsed.data.GOOGLE_REDIRECT_URI.trim(),
    publicOrigin: parsed.data.PUBLIC_ORIGIN.replace(/\/$/, ""),
    adminToken: parsed.data.ADMIN_TOKEN,
    salesToken: parsed.data.SALES_TOKEN,
    requireAdmin: parsed.data.REQUIRE_ADMIN === "1" || parsed.data.REQUIRE_ADMIN === "true",
  };
}
