/**
 * Configuration from environment variables, with an optional .env file
 * (simple KEY=VALUE lines, no dependency). Real environment variables win.
 */
import { readFileSync, existsSync } from "node:fs";

export function loadDotEnv(file = ".env") {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const list = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);

export function configFromEnv(env = process.env) {
  return {
    port: Number(env.PORT) || 3000,
    host: env.HOST || "127.0.0.1",
    secret: env.ENGINE_SECRET || "",
    devToolsToken: env.DEV_TOOLS_TOKEN || "",
    voice: {
      livekit: { url: env.LIVEKIT_URL || "", apiKey: env.LIVEKIT_API_KEY || "", apiSecret: env.LIVEKIT_API_SECRET || "" },
      stunUrls: env.STUN_URLS ? list(env.STUN_URLS) : undefined,
      turnUrls: list(env.TURN_URLS),
      turnUsername: env.TURN_USERNAME || "",
      turnCredential: env.TURN_CREDENTIAL || "",
    },
  };
}
