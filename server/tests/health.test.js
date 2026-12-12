import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createApp } from "../src/app.js";

const logger = {
  info() {},
  warn() {},
  error() {},
};

async function withServer(config, run) {
  const app = createApp({ config, logger });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address();
    await run(port);
  } finally {
    server.close();
    await once(server, "close");
  }
}

test("liveness returns no dependency details", async () => {
  await withServer({ databaseUrl: null }, async (port) => {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/health/live`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: "live" });
  });
});

test("readiness reports a missing database instead of claiming it is up", async () => {
  await withServer({ databaseUrl: null }, async (port) => {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/health/ready`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      status: "ready",
      database: "not_configured",
    });
  });
});

test("an unknown route is a problem response", async () => {
  await withServer({ databaseUrl: null }, async (port) => {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/reservations`);
    assert.equal(response.status, 404);
    assert.match(response.headers.get("content-type") ?? "", /application\/problem\+json/);
    const body = await response.json();
    assert.equal(body.code, "not_found");
  });
});
