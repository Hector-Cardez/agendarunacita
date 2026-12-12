import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { createApp } from "./app.js";
import { loadConfig } from "./config/env.js";

function loadLocalEnv() {
  for (const file of [path.resolve(".env"), path.resolve("..", ".env")]) {
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      const eq = trimmed.indexOf("=");
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
    break;
  }
}

function builtClient() {
  const configured = process.env.CLIENT_DIST;
  const candidate = configured
    ? path.resolve(configured)
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
  return existsSync(path.join(candidate, "index.html")) ? candidate : null;
}

loadLocalEnv();
const config = loadConfig();
config.dataDir ??= path.resolve("var");
const logger = pino({
  level: config.nodeEnv === "test" ? "silent" : "info",
  redact: ["req.headers.authorization", "req.headers.cookie"],
});
const app = createApp({ config, logger, clientDist: builtClient() });

const server = app.listen(config.port, config.host, () => {
  logger.info({ host: config.host, port: config.port }, "api_listening");
});

function shutdown() {
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
