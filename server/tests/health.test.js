import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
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

test("a business address serves the built page and the API stays on /api", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-web-"));
  await writeFile(path.join(directory, "index.html"), "<!doctype html><title>AgendarUnaCita</title>");
  const app = createApp({
    config: { databaseUrl: null },
    logger,
    clientDist: directory,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address();
    const page = await fetch(`http://127.0.0.1:${port}/doctor-xavier`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /AgendarUnaCita/);
    const api = await fetch(`http://127.0.0.1:${port}/api/v1/reservations`);
    assert.equal(api.status, 404);
    assert.match(api.headers.get("content-type") ?? "", /application\/problem\+json/);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});

test("admin routes stay closed when a password is required", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-admin-"));
  const app = createApp({
    config: {
      databaseUrl: null,
      dataDir: directory,
      requireAdmin: true,
      adminToken: "test-token",
    },
    logger,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const { port } = server.address();
    const blocked = await fetch(`http://127.0.0.1:${port}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Consultorio" }),
    });
    assert.equal(blocked.status, 401);
    assert.equal((await blocked.json()).code, "admin_required");

    const opened = await fetch(`http://127.0.0.1:${port}/api/v1/organizations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer test-token",
      },
      body: JSON.stringify({ name: "Consultorio" }),
    });
    assert.equal(opened.status, 201);
    const created = await opened.json();
    const profile = await fetch(`http://127.0.0.1:${port}/api/v1/organizations/${created.slug}`);
    assert.equal(profile.status, 200);
    const publicBody = await profile.json();
    assert.equal(publicBody.name, "Consultorio");
    assert.equal(publicBody.google, undefined);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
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
