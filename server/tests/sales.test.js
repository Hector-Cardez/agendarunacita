import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createPostalCatalog } from "../src/modules/postal/catalog.js";

function googleDouble() {
  const pending = new Map();
  let step = 0;
  const tokens = {
    first: { token: "refresh-first", account: "first@example.com" },
    second: { token: "refresh-second", account: "second@example.com" },
    third: { token: "refresh-third", account: "third@example.com" },
    fourth: { token: "refresh-fourth", account: "fourth@example.com" },
  };
  return {
    configured: true,
    newState() {
      step += 1;
      return `state-${step}`;
    },
    rememberState(state, slug) {
      pending.set(state, slug);
    },
    consumeState(state) {
      const slug = pending.get(state) ?? null;
      pending.delete(state);
      return slug;
    },
    authorizationUrl(state) {
      return `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`;
    },
    async exchangeCode(code) {
      return tokens[code].token;
    },
    accountFrom(calendars) {
      return calendars.find((calendar) => calendar.primary)?.id ?? null;
    },
    async listCalendars(token) {
      const found = Object.values(tokens).find((item) => item.token === token);
      return [{ id: found.account, name: found.account, accessRole: "owner", primary: true }];
    },
  };
}

async function listen(config, google) {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-sales-"));
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory, publicOrigin: "http://127.0.0.1:5173", ...config },
    logger: { info() {}, warn() {}, error() {} },
    google,
    postalCatalog: createPostalCatalog(null, {}),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    directory,
    base: `http://127.0.0.1:${server.address().port}`,
    async close() {
      server.close();
      await once(server, "close");
      await rm(directory, { recursive: true, force: true });
    },
  };
}

async function connect(base, slug, code) {
  const start = await fetch(`${base}/api/v1/organizations/${slug}/google/start`, { redirect: "manual" });
  const state = new URL(start.headers.get("location")).searchParams.get("state");
  return fetch(`${base}/api/v1/google/callback?code=${code}&state=${state}`, { redirect: "manual" });
}

test("the sales door stays shut until its own password is presented", async () => {
  const closed = await listen({ salesToken: "", adminToken: "business-secret" });
  try {
    const hidden = await fetch(`${closed.base}/api/v1/sales/clients`);
    assert.equal(hidden.status, 404);
    assert.equal((await hidden.json()).code, "sales_unconfigured");
  } finally {
    await closed.close();
  }

  const shared = await listen({ salesToken: "same-secret", adminToken: "same-secret" });
  try {
    const blocked = await fetch(`${shared.base}/api/v1/sales/clients`, {
      headers: { authorization: "Bearer same-secret" },
    });
    assert.equal(blocked.status, 404);
    assert.equal((await blocked.json()).code, "sales_unconfigured");
  } finally {
    await shared.close();
  }
});

test("a client keeps one Google account until the sales door allows more", async () => {
  const google = googleDouble();
  const session = await listen({ salesToken: "sales-secret", adminToken: "business-secret" }, google);
  const { base } = session;
  try {
    const reserved = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Adminsales" }),
    });
    assert.equal(reserved.status, 422);

    const missing = await fetch(`${base}/api/v1/sales/clients`);
    assert.equal(missing.status, 401);
    assert.equal((await missing.json()).code, "sales_required");
    const wrongDoor = await fetch(`${base}/api/v1/sales/clients`, {
      headers: { authorization: "Bearer business-secret" },
    });
    assert.equal(wrongDoor.status, 401);

    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Clínica Norte" }),
    });
    const organization = await created.json();
    const slug = organization.slug;
    const headers = { authorization: "Bearer sales-secret", "content-type": "application/json" };
    const listed = await fetch(`${base}/api/v1/sales/clients`, { headers });
    const clients = await listed.json();
    assert.equal(listed.status, 200);
    assert.equal(clients.clients[0].maxGoogleAccounts, 1);
    assert.equal(JSON.stringify(clients).includes("refresh"), false);

    await connect(base, slug, "first");
    const replaced = await connect(base, slug, "second");
    assert.equal(replaced.headers.get("location"), `http://127.0.0.1:5173/${slug}/admin`);
    const stored = await readFile(path.join(session.directory, "organizations.json"), "utf8");
    assert.equal(stored.includes("refresh-second"), true);
    assert.equal(stored.includes("refresh-first"), false);

    const opened = await fetch(`${base}/api/v1/sales/clients/${slug}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ maxGoogleAccounts: 2 }),
    });
    assert.equal(opened.status, 200);
    await connect(base, slug, "third");
    const editor = await fetch(`${base}/api/v1/organizations/${slug}/editor`);
    const body = await editor.json();
    assert.equal(body.googleCalendar.accounts.length, 2);
    assert.equal(body.googleCalendar.maxAccounts, 2);
    const page = await fetch(`${base}/api/v1/organizations/${slug}`);
    const published = JSON.stringify(await page.json());
    assert.equal(published.includes("second@example.com"), false);
    assert.equal(published.includes("third@example.com"), false);
    assert.equal(published.includes("maxAccounts"), false);
    assert.equal(published.includes("refresh-"), false);

    const tooLow = await fetch(`${base}/api/v1/sales/clients/${slug}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ maxGoogleAccounts: 1 }),
    });
    assert.equal(tooLow.status, 409);
    assert.equal((await tooLow.json()).code, "google_accounts_connected");

    const limited = await connect(base, slug, "fourth");
    assert.equal(limited.headers.get("location"), `http://127.0.0.1:5173/${slug}/admin?google=limit`);
    const after = await readFile(path.join(session.directory, "organizations.json"), "utf8");
    assert.equal(after.includes("refresh-fourth"), false);
    assert.equal(after.includes("refresh-second"), true);
    assert.equal(after.includes("refresh-third"), true);
  } finally {
    await session.close();
  }
});
