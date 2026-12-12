import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createPostalCatalog } from "../src/modules/postal/catalog.js";

const busyStart = "2026-12-21T21:00:00.000Z";
const busyEnd = "2026-12-21T22:00:00.000Z";
const freeStart = "2026-12-21T22:00:00.000Z";
const sundayStart = "2026-12-20T22:00:00.000Z";

test("hours stay closed until a clinic exists, then a free hour can be booked once", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-book-"));
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory },
    logger: { info() {}, warn() {}, error() {} },
    postalCatalog: createPostalCatalog(null, {
      97000: { s: "Yucatán", m: "Mérida", n: ["Mérida Centro"] },
    }),
    readCalendar: async (url) => {
      const second = String(url).includes("second");
      return {
        host: "calendar.google.com",
        requestedUrl: url,
        checkedAt: "2026-12-05T18:00:00.000Z",
        name: second ? "Recepción" : "Consultas",
        account: second ? "recepcion@example.com" : null,
        events: [
          {
            start: second ? "2026-12-21T23:00:00.000Z" : busyStart,
            end: second ? "2026-12-22T00:00:00.000Z" : busyEnd,
            summary: second ? "Otra consulta" : "Paciente privado",
            allDay: false,
            busy: true,
          },
        ],
      };
    },
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Consultorio Sur" }),
    });
    const organization = await created.json();
    const slug = organization.slug;
    const linked = await fetch(`${base}/api/v1/organizations/${slug}/calendar-feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://calendar.google.com/calendar/ical/x/private-secret/basic.ics",
      }),
    });
    assert.equal(linked.status, 200);

    const closed = await fetch(`${base}/api/v1/organizations/${slug}/availability?date=2026-12-21`);
    assert.deepEqual((await closed.json()).slots, []);
    const tooSoon = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: freeStart, name: "Ana López", phone: "9991112233" }),
    });
    assert.equal(tooSoon.status, 422);
    assert.equal((await tooSoon.json()).code, "clinic_required");

    const day = await fetch(`${base}/api/v1/organizations/${slug}/availability?date=2026-12-21`);
    const availability = await day.json();
    assert.deepEqual(availability.slots, []);
    assert.equal(JSON.stringify(availability).includes("Paciente privado"), false);

    const clinic = await fetch(`${base}/api/v1/organizations/${slug}/clinics`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clinics: [{ name: "Centro", postalCode: "97000", neighborhood: "Mérida Centro" }],
      }),
    });
    const place = await clinic.json();
    assert.equal(clinic.status, 200);
    const clinicId = place.clinics[0].id;

    const open = await fetch(
      `${base}/api/v1/organizations/${slug}/availability?date=2026-12-21&clinicId=${clinicId}`,
    );
    const hours = await open.json();
    assert.equal(hours.slots.find((slot) => slot.start === busyStart).state, "free");
    assert.equal(JSON.stringify(hours).includes("Paciente privado"), false);

    const booked = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: freeStart, name: "Ana López", phone: "9991112233", clinicId }),
    });
    const confirmation = await booked.json();
    assert.equal(booked.status, 201);
    assert.equal(confirmation.status, "booked");
    assert.equal(JSON.stringify(confirmation).includes("Ana"), false);

    const again = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: freeStart, name: "Luis Pérez", phone: "9991112244", clinicId }),
    });
    assert.equal(again.status, 409);

    const after = await fetch(
      `${base}/api/v1/organizations/${slug}/availability?date=2026-12-21&clinicId=${clinicId}`,
    );
    const updated = await after.json();
    assert.equal(updated.slots.find((slot) => slot.start === freeStart).state, "busy");
    assert.equal(JSON.stringify(updated).includes("Ana"), false);

    const sunday = await fetch(`${base}/api/v1/organizations/${slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ start: sundayStart, name: "Marta Díaz", phone: "9990001122", clinicId }),
    });
    assert.equal(sunday.status, 201);

    const list = await fetch(`${base}/api/v1/organizations/${slug}/bookings`);
    const names = (await list.json()).bookings.map((booking) => booking.name);
    assert.deepEqual(names, ["Marta Díaz", "Ana López"]);

    const second = await fetch(`${base}/api/v1/organizations/${slug}/calendar-feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://calendar.google.com/calendar/ical/recepcion%40example.com/private-second/basic.ics",
      }),
    });
    const feeds = await second.json();
    assert.equal(second.status, 200);
    assert.equal(feeds.calendarFeeds.length, 2);
    assert.equal(feeds.calendarFeeds.some((feed) => feed.name === "Recepción"), true);
    const both = await fetch(
      `${base}/api/v1/organizations/${slug}/availability?date=2026-12-21&clinicId=${clinicId}`,
    );
    const combined = await both.json();
    assert.equal(
      combined.slots.find((slot) => slot.start === "2026-12-21T23:00:00.000Z").state,
      "free",
    );
    assert.equal(JSON.stringify(combined).includes("Otra consulta"), false);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});
