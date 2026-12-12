import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import {
  loadCalendarLink,
  normalizeCalendarUrl,
  parseCalendar,
} from "../src/modules/organizations/calendar.js";

const now = new Date("2026-12-04T18:00:00Z");
const publicLookup = async () => [{ address: "142.250.72.14", family: 4 }];

test("a private or non-https calendar link is refused before any request", async () => {
  let called = false;
  const fetch = () => {
    called = true;
  };
  const samples = [
    "http://calendar.google.com/basic.ics",
    "https://user:secret@calendar.google.com/basic.ics",
    "https://127.0.0.1/basic.ics",
    "https://169.254.169.254/basic.ics",
    "file:///tmp/basic.ics",
    "webcal://localhost/basic.ics",
  ];
  for (const sample of samples) {
    await assert.rejects(loadCalendarLink(sample, { fetch, lookup: publicLookup, now }));
  }
  const redirected = new Response(null, {
    status: 302,
    headers: { location: "https://169.254.169.254/latest" },
  });
  await assert.rejects(
    loadCalendarLink("https://calendar.google.com/calendar/ical/x/private-secret/basic.ics", {
      fetch: async () => redirected,
      lookup: async (host) =>
        host === "169.254.169.254"
          ? [{ address: "169.254.169.254", family: 4 }]
          : [{ address: "142.250.72.14", family: 4 }],
      now,
    }),
  );
  assert.equal(called, false);
});

test("a Google add-calendar link is turned into the public iCal file", async () => {
  const id = "demo@group.calendar.google.com";
  const cid = Buffer.from(id).toString("base64").replace(/=+$/, "");
  const normalized = normalizeCalendarUrl(`https://calendar.google.com/calendar/u/0?cid=${cid}`);
  assert.equal(
    normalized.href,
    `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`,
  );
  await assert.rejects(
    () =>
      loadCalendarLink(`https://calendar.google.com/calendar/u/0?cid=${cid}`, {
        fetch: async (href) => {
          assert.match(href, /\/public\/basic\.ics$/);
          return new Response("missing", { status: 404 });
        },
        lookup: publicLookup,
        now,
      }),
    (error) => error.code === "calendar_not_public",
  );
});

test("an iCal link is read and a yearly date is expanded into the current window", async () => {
  const ics = [
    "BEGIN:VCALENDAR",
    "X-WR-CALNAME:Consultas",
    "BEGIN:VEVENT",
    "UID:visit-1",
    "DTSTART:20261212T150000Z",
    "DTEND:20261212T154000Z",
    "SUMMARY:Primera consulta",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:holiday",
    "DTSTART;VALUE=DATE:20201225",
    "DTEND;VALUE=DATE:20201226",
    "RRULE:FREQ=YEARLY",
    "SUMMARY:Navidad",
    "END:VEVENT",
    "BEGIN:VEVENT",
    "UID:secret-note",
    "STATUS:CANCELLED",
    "DTSTART:20261210T150000Z",
    "DTEND:20261210T160000Z",
    "SUMMARY:do-not-show",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");
  const loaded = await loadCalendarLink(
    "webcal://calendar.google.com/calendar/ical/doctor%40example.com/private-secret/basic.ics",
    {
      fetch: async () => new Response(ics, { status: 200 }),
      lookup: publicLookup,
      now,
    },
  );
  assert.equal(loaded.host, "calendar.google.com");
  assert.equal(loaded.name, "Consultas");
  assert.equal(loaded.account, "doctor@example.com");
  assert.equal(loaded.requestedUrl.includes("private-secret"), true);
  const group = await loadCalendarLink(
    "https://calendar.google.com/calendar/ical/demo%40group.calendar.google.com/private-secret/basic.ics",
    {
      fetch: async () => new Response(ics, { status: 200 }),
      lookup: publicLookup,
      now,
    },
  );
  assert.equal(group.account, null);
  assert.equal(group.name, "Consultas");
  assert.equal(loaded.events.some((event) => event.summary === "Primera consulta"), true);
  assert.equal(loaded.events.some((event) => event.summary === "Navidad"), true);
  assert.equal(loaded.events.some((event) => event.summary === "do-not-show"), false);
  const parsed = parseCalendar(ics, now);
  assert.equal(parsed.some((event) => event.start.startsWith("2026-12-25")), true);
});

test("the saved calendar link is not returned to the browser", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-cal-"));
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory },
    logger: { info() {}, warn() {}, error() {} },
    readCalendar: async () => ({
      host: "calendar.google.com",
      requestedUrl: "https://calendar.google.com/calendar/ical/x/private-secret/basic.ics",
      checkedAt: now.toISOString(),
      name: "Consultas",
      account: "doctor@example.com",
      events: [
        {
          start: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
          end: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 40 * 60 * 1000).toISOString(),
          summary: "Primera consulta",
          allDay: false,
        },
      ],
    }),
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const created = await fetch(`${base}/api/v1/organizations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Consultorio Norte" }),
    });
    const organization = await created.json();
    const saved = await fetch(`${base}/api/v1/organizations/${organization.slug}/calendar-feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://calendar.google.com/calendar/ical/x/private-secret/basic.ics",
      }),
    });
    const body = await saved.json();
    assert.equal(saved.status, 200);
    assert.equal(body.calendarFeeds.length, 1);
    assert.equal(body.calendarFeeds[0].name, "Consultas");
    assert.equal(body.calendarFeeds[0].account, "doctor@example.com");
    assert.equal(body.calendarFeeds[0].host, "calendar.google.com");
    assert.equal(body.calendarFeeds[0].events[0].summary, "Primera consulta");
    assert.equal(body.calendars.google, "not_connected");
    assert.equal(JSON.stringify(body).includes("private-secret"), false);
    const published = await fetch(`${base}/api/v1/organizations/${organization.slug}`);
    const page = await published.json();
    assert.equal(JSON.stringify(page).includes("Primera consulta"), false);
    assert.equal(JSON.stringify(page).includes("private-secret"), false);
    assert.equal(Object.hasOwn(page, "calendarFeeds"), false);

    const stored = await readFile(path.join(directory, "organizations.json"), "utf8");
    assert.equal(stored.includes("private-secret"), true);

    const removed = await fetch(
      `${base}/api/v1/organizations/${organization.slug}/calendar-feed/${body.calendarFeeds[0].id}`,
      { method: "DELETE" },
    );
    const after = await removed.json();
    assert.equal(after.calendarFeeds.length, 0);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});

test("a page keeps at most three calendars and a repeat link refreshes the same one", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "agendar-cal-"));
  let calls = 0;
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory },
    logger: { info() {}, warn() {}, error() {} },
    readCalendar: async (url) => {
      calls += 1;
      return {
        host: "calendar.google.com",
        requestedUrl: url,
        checkedAt: now.toISOString(),
        name: `Calendario ${calls}`,
        account: null,
        events: [],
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
      body: JSON.stringify({ name: "Consultorio Tres" }),
    });
    const organization = await created.json();
    const links = ["one", "two", "three"].map(
      (name) => `https://calendar.google.com/calendar/ical/${name}/private-${name}/basic.ics`,
    );
    for (const url of links) {
      const saved = await fetch(`${base}/api/v1/organizations/${organization.slug}/calendar-feed`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      assert.equal(saved.status, 200);
    }
    const extra = await fetch(`${base}/api/v1/organizations/${organization.slug}/calendar-feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        url: "https://calendar.google.com/calendar/ical/four/private-four/basic.ics",
      }),
    });
    assert.equal(extra.status, 422);
    assert.equal((await extra.json()).code, "too_many_calendars");

    const again = await fetch(`${base}/api/v1/organizations/${organization.slug}/calendar-feed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: links[0] }),
    });
    const body = await again.json();
    assert.equal(again.status, 200);
    assert.equal(body.calendarFeeds.length, 3);
    assert.equal(JSON.stringify(body).includes("private-"), false);
  } finally {
    server.close();
    await once(server, "close");
    await rm(directory, { recursive: true, force: true });
  }
});
