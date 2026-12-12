import { DurableObject } from "cloudflare:workers";

const PORT = 3000;
const READY_PATH = "/api/v1/health/live";
const IDLE_MS = 10 * 60 * 1000;

function containerEnv(env) {
  const values = {
    NODE_ENV: "production",
    HOST: "0.0.0.0",
    PORT: String(PORT),
    DATA_DIR: "/data",
  };
  for (const name of [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REDIRECT_URI",
    "PUBLIC_ORIGIN",
  ]) {
    if (typeof env[name] === "string" && env[name].length > 0) values[name] = env[name];
  }
  return values;
}

export class AppContainer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.starting = undefined;
    this.monitoring = undefined;
    const container = ctx.container;
    if (container?.running) {
      void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(IDLE_MS));
      this.observeExit();
    }
  }

  async fetch(request) {
    this.starting ??= this.startAndWait().finally(() => {
      this.starting = undefined;
    });
    await this.starting;

    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";
    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");
    return this.ctx.container.getTcpPort(PORT).fetch(forwarded);
  }

  async startAndWait() {
    const container = this.ctx.container;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "basic",
        enableInternet: true,
        env: containerEnv(this.env),
      });
    }
    this.observeExit();
    await container.setInactivityTimeout(IDLE_MS);

    const port = container.getTcpPort(PORT);
    for (let attempt = 0; attempt < 90; attempt += 1) {
      try {
        const response = await port.fetch(`http://container${READY_PATH}`, {
          signal: AbortSignal.timeout(1000),
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        // The process is still starting.
      }
      await scheduler.wait(500);
    }
    throw new Error("The app container did not become ready.");
  }

  observeExit() {
    if (this.monitoring) return;
    this.monitoring = this.ctx.container
      .monitor()
      .catch(() => {})
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }
}

export default {
  async fetch(request, env) {
    return env.APP_CONTAINER.getByName("agendarunacita").fetch(request);
  },
};
