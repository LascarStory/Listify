import "server-only";

import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  /** The public address people open, e.g. https://listify.example.com */
  APP_URL: z.url().default("http://localhost:3000"),
  BETTER_AUTH_SECRET: z.string().min(32),
  /** "closed" stops new accounts from being created. Existing ones still work. */
  SIGNUP: z.enum(["open", "closed"]).default("open"),
  /** The header your reverse proxy or tunnel puts the visitor's IP in. */
  CLIENT_IP_HEADER: z.string().default("x-forwarded-for"),
  /** Turns request limits off. For automated tests only. */
  RATE_LIMIT: z.enum(["on", "off"]).default("on"),
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  LISTIFY_AI_MODEL: z.string().default("claude-opus-5-6"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Read lazily so `next build` works without any secrets present. */
export function env(): Env {
  if (cached) return cached;
  // Compose passes unset optional variables as empty strings.
  const present = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ""));
  const parsed = schema.safeParse(present);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return (cached = parsed.data);
}
