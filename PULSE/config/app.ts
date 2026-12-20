import "dotenv/config";
import { z } from "zod";
import { features } from "./features";
const n = z.coerce.number().int().positive();
export const env = z
  .object({
    APP_URL: z.url().default("http://localhost:3000"),
    DATABASE_URL: z.string().optional(),
    X_DAILY_REQUESTS: n.default(100),
    X_POLL_SECONDS: n.min(15).default(90),
    X_MODE: z.enum(["stream", "poll", "auto"]).default("poll"),
    MARKET_SECONDS: n.min(30).default(60),
    SESSION_SECRET: z.string().optional(),
    PULSE_PASSWORD: z.string().optional(),
    PORT_API: n.default(4300),
  })
  .parse(process.env);
export function on(k: (typeof features)[number]) {
  return (
    z
      .enum(["true", "false"])
      .default("true")
      .parse(process.env["ENABLE_" + k]) === "true"
  );
}
features.forEach(on);
if (
  process.env.NODE_ENV === "production" ||
  process.env.DISCORD_BOT_TOKEN ||
  process.env.X_BEARER_TOKEN ||
  env.PULSE_PASSWORD ||
  !["localhost", "127.0.0.1"].includes(new URL(env.APP_URL).hostname)
) {
  if (
    (env.SESSION_SECRET?.length || 0) < 32 ||
    (env.PULSE_PASSWORD?.length || 0) < 12
  )
    throw Error("Set SESSION_SECRET (32+ characters) and PULSE_PASSWORD (12+)");
}
if (env.DATABASE_URL)
  z.string()
    .regex(/^postgres(ql)?:\/\//)
    .parse(env.DATABASE_URL);
