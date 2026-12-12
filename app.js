import pino from "pino";
import { createApp } from "./server/src/app.js";
import { loadConfig } from "./server/src/config/env.js";

const config = loadConfig();
config.dataDir ??= "/tmp/agendar";

const logger = pino({
  level: config.nodeEnv === "test" ? "silent" : "info",
  redact: ["req.headers.authorization", "req.headers.cookie"],
});

const app = createApp({ config, logger });

export default app;
