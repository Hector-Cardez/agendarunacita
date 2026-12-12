import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createPostalCatalog } from "../src/modules/postal/catalog.js";

const busyStart = "2026-12-21T22:00:00.000Z";

function googleDouble() {
  const events = [];
  const pending = new Map();
  return {
    events,
    configured: true,
    newState() {
      return "state-clinics";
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
    accountFrom(calendars) {
      return calendars.find((calendar) => calendar.primary)?.id ?? null;
    },
    async listCalendars() {
      return [
        { id: "primary@example.com", name: "Personal", accessRole: "owner", primary: true },
        { id: "north-cal", name: "Consultorio norte", accessRole: "owner" },
        { id: "south-cal", name: "Consultorio sur", accessRole: "owner" },
      ];
    },
    async listBusy(_token, calendarId) {
      if (calendarId === "north-cal") {
        return [{ start: busyStart, end: "2026-12-21T23:00:00.000Z" }];
      }
      return [];
    },
    async createEvent(_token, calendarId) {
      const event = { id: `event-${events.length + 1}`, calendarId };
      events.push(event);
      return event;
    },
    async deleteEvent() {},
    async updateEvent() {},
  };
}

test("each clinic keeps its own calendar and the public page hides that calendar", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-clinics-"));
  const google = googleDouble();
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory, publicOrigin: "http://127.0.0.1:5173" },
    logger: { info() {}, warn() {}, error() {} },
    google,
    postalCatalog: createPostalCatalog(null, {
      97000: { s: "Yucatán", m: "Mérida", n: ["Mérida Centro"] },
      77500: { s: "Quintana Roo", m: "Benito Juárez", c: "Cancún", n: ["Cancún Centro"] },
    }),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Doctor Varias Clínicas" }),
    });
    const organization = await created.json();
    const slug = organization.slug;
    const start = await fetch(`${base}/api/v1/organizations/${slug}/google/start`, {
      redirect: "manual",
    });
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    await fetch(`${base}/api/v1/google/callback?code=ok&state=${state}`, { redirect: "manual" });

    const saved = await fetch(`${base}/api/v1/organizations/${slug}/clinics`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clinics: [
          { name: "Norte", postalCode: "97000", neighborhood: "Mérida Centro", calendarId: "north-cal" },
          { name: "Sur", postalCode: "77500", neighborhood: "Cancún Centro", calendarId: "south-cal" },
        ],
      }),
    });
    const body = await saved.json();
    assert.equal(saved.status, 200);
    assert.equal(body.clinics.length, 2);
    assert.equal(body.clinics[0].place, "Mérida Centro, Mérida, Yucatán");
    assert.equal(body.clinics[1].place, "Cancún Centro, Cancún, Benito Juárez, Quintana Roo");
    assert.equal(JSON.stringify(body).includes("north-cal"), false);
    assert.equal(JSON.stringify(body).includes("refresh-secret"), false);

    const repeated = await fetch(`${base}/api/v1/organizations/${slug}/clinics`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clinics: [
          { name: "Norte", postalCode: "97000", neighborhood: "Mérida Centro", calendarId: "north-cal" },
          { name: "Otro", postalCode: "77500", neighborhood: "Cancún Centro", calendarId: "north-cal" },
        ],
      }),
    });
    assert.equal(repeated.status, 422);
    assert.equal((await repeated.json()).code, "calendar_already_used");

    const listed = await fetch(`${base}/api/v1/organizations/${slug}/google/calendars`);
    const calendars = await listed.json();
    const north = calendars.calendars.find((calendar) => calendar.id === "north-cal");
    assert.equal(north.clinicId, body.clinics[0].id);

    const northDay = await fetch(
      `${base}/api/v1/organizations/${slug}/availability?date=2026-12-21&clinicId=${body.clinics[0].id}`,
    );
    const northSlots = await northDay.json();
    assert.equal(northSlots.slots.find((slot) => slot.start === busyStart).state, "busy");
    assert.equal(JSON.stringify(northSlots).includes("Paciente"), false);

    const southDay = await fetch(
      `${base}/api/v1/organizations/${slug}/availability?date=2026-12-21&clinicId=${body.clinics[1].id}`,
    );
    const southSlots = await southDay.json();
    assert.equal(southSlots.slots.find((slot) => slot.start === busyStart).state, "free");

    const missingClinic = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: busyStart, name: "Ana López", phone: "9991112233" }),
    });
    assert.equal(missingClinic.status, 422);
    assert.equal((await missingClinic.json()).code, "unknown_clinic");

    const atNorth = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        start: busyStart,
        name: "Ana López",
        phone: "9991112233",
        clinicId: body.clinics[0].id,
      }),
    });
    assert.equal(atNorth.status, 409);

    const atSouth = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        start: busyStart,
        name: "Ana López",
        phone: "9991112233",
        clinicId: body.clinics[1].id,
      }),
    });
    assert.equal(atSouth.status, 201);
    assert.deepEqual(
      google.events.map((event) => event.calendarId),
      ["south-cal"],
    );
    assert.equal(JSON.stringify(await atSouth.json()).includes("Ana"), false);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});
