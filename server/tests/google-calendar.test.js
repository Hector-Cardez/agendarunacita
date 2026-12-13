import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createPostalCatalog } from "../src/modules/postal/catalog.js";

const visitStart = "2026-12-21T22:00:00.000Z";

function googleDouble() {
  const events = [];
  const pending = new Map();
  return {
    events,
    configured: true,
    newState() {
      return "state-1";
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
    async exchangeCode() {
      return "refresh-secret";
    },
    async listCalendars() {
      return [
        { id: "primary@example.com", name: "Personal", accessRole: "owner", primary: true },
        {
          id: "agenda-id",
          name: "Agenda tu cita / consultorio",
          accessRole: "owner",
          primary: false,
        },
        { id: "shared", name: "Compartido", accessRole: "reader", primary: false },
      ];
    },
    accountFrom(calendars) {
      return calendars.find((calendar) => calendar.primary)?.id ?? null;
    },
    async createEvent(_token, calendarId, booking) {
      const id = `event-${events.length + 1}`;
      events.push({ id, calendarId, name: booking.name });
      return { id };
    },
    async updateEvent() {},
    async deleteEvent(_token, calendarId, eventId) {
      const index = events.findIndex((event) => event.id === eventId && event.calendarId === calendarId);
      if (index >= 0) events.splice(index, 1);
    },
  };
}

test("connecting Google selects Agenda tu cita and a visit is created and deleted there", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-google-"));
  const google = googleDouble();
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory, publicOrigin: "http://127.0.0.1:5173" },
    logger: { info() {}, warn() {}, error() {} },
    google,
    postalCatalog: createPostalCatalog(null, {
      97000: { s: "Yucatán", m: "Mérida", n: ["Mérida Centro"] },
    }),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Consultorio Google" }),
    });
    const organization = await created.json();
    assert.equal(organization.googleCalendar.status, "not_connected");

    const start = await fetch(`${base}/api/v1/organizations/${organization.slug}/google/start`, {
      redirect: "manual",
    });
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const callback = await fetch(`${base}/api/v1/google/callback?code=ok&state=${state}`, {
      redirect: "manual",
    });
    assert.equal(callback.headers.get("location"), `http://127.0.0.1:5173/${organization.slug}/admin`);

    const current = await fetch(`${base}/api/v1/organizations/${organization.slug}/editor`);
    const body = await current.json();
    const published = await fetch(`${base}/api/v1/organizations/${organization.slug}`);
    const page = await published.json();
    assert.equal(JSON.stringify(page).includes("primary@example.com"), false);
    assert.equal(JSON.stringify(page).includes("agenda-id"), false);
    assert.equal(body.googleCalendar.status, "connected");
    assert.equal(body.googleCalendar.account, "primary@example.com");
    assert.equal(JSON.stringify(body).includes("agenda-id"), false);
    assert.equal(JSON.stringify(body).includes("refresh-secret"), false);
    const calendars = await fetch(`${base}/api/v1/organizations/${organization.slug}/google/calendars`);
    const listed = await calendars.json();
    assert.equal(listed.calendars.find((calendar) => calendar.id === "agenda-id").selected, true);
    assert.equal(body.calendars.google, "connected");

    const stored = await readFile(path.join(directory, "organizations.json"), "utf8");
    assert.equal(stored.includes("refresh-secret"), true);

    const closed = await fetch(`${base}/api/v1/organizations/${organization.slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: visitStart, name: "Ana López", phone: "9991112233" }),
    });
    assert.equal(closed.status, 422);
    assert.equal((await closed.json()).code, "clinic_required");
    assert.equal(google.events.length, 0);

    const place = await fetch(`${base}/api/v1/organizations/${organization.slug}/clinics`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clinics: [
          {
            name: "Centro",
            postalCode: "97000",
            neighborhood: "Mérida Centro",
            calendarId: "agenda-id",
          },
        ],
      }),
    });
    const clinic = await place.json();
    assert.equal(place.status, 200);

    const booked = await fetch(`${base}/api/v1/organizations/${organization.slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        start: visitStart,
        name: "Ana López",
        phone: "9991112233",
        clinicId: clinic.clinics[0].id,
      }),
    });
    const confirmation = await booked.json();
    assert.equal(booked.status, 201);
    assert.equal(google.events.length, 1);
    assert.equal(google.events[0].calendarId, "agenda-id");
    assert.equal(JSON.stringify(confirmation).includes("Ana"), false);

    const removed = await fetch(
      `${base}/api/v1/organizations/${organization.slug}/bookings/${confirmation.id}`,
      { method: "DELETE" },
    );
    assert.equal(removed.status, 200);
    assert.equal(google.events.length, 0);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});

test("google start hands the admin a sign-in address only after the password", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-google-auth-"));
  const google = googleDouble();
  const app = createApp({
    config: {
      databaseUrl: null,
      dataDir: directory,
      publicOrigin: "http://127.0.0.1:5173",
      requireAdmin: true,
      adminToken: "test-token",
    },
    logger: { info() {}, warn() {}, error() {} },
    google,
    postalCatalog: createPostalCatalog(null, {}),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer test-token",
      },
      body: JSON.stringify({ name: "Consultorio Cerrado" }),
    });
    const organization = await created.json();
    const start = `${base}/api/v1/organizations/${organization.slug}/google/start`;
    const blocked = await fetch(start, { headers: { accept: "application/json" } });
    assert.equal(blocked.status, 401);
    assert.equal((await blocked.json()).code, "admin_required");

    const opened = await fetch(start, {
      headers: { accept: "application/json", authorization: "Bearer test-token" },
    });
    assert.equal(opened.status, 200);
    assert.equal(
      (await opened.json()).url,
      "https://accounts.google.com/o/oauth2/v2/auth?state=state-1",
    );
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});
