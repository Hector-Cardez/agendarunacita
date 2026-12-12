import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import sharp from "sharp";
import { businessPaths, inkForHex, whatsappHref } from "@agendarunacita/contracts";
import { createApp } from "../src/app.js";
import { createPostalCatalog } from "../src/modules/postal/catalog.js";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

let server;
let base;
let directory;

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "agendar-org-"));
  const app = createApp({
    config: { databaseUrl: null, dataDir: directory },
    logger: { info() {}, warn() {}, error() {} },
    postalCatalog: createPostalCatalog(null, {
      97000: { s: "Yucatán", m: "Mérida", n: ["Los Cocos", "Mérida Centro"] },
      77500: { s: "Quintana Roo", m: "Benito Juárez", c: "Cancún", n: ["Cancún Centro"] },
    }),
  });
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await once(server, "close");
  await rm(directory, { recursive: true, force: true });
});

function multipart(content, type, filename, fields = {}) {
  const boundary = "----agendar";
  const chunks = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  chunks.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: ${type}\r\n\r\n`,
    ),
  );
  chunks.push(content);
  chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return {
    body: Buffer.concat(chunks),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
  };
}

async function send(urlPath, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (options.json) {
    headers["content-type"] = "application/json";
    options = { ...options, body: JSON.stringify(options.json) };
  }
  const response = await fetch(`${base}${urlPath}`, { ...options, headers });
  const text = await response.text();
  let body = null;
  if (text && (response.headers.get("content-type") ?? "").includes("json")) {
    body = JSON.parse(text);
  }
  return { status: response.status, body, response, text };
}

test("public and admin paths are derived from the business slug", () => {
  assert.deepEqual(businessPaths("clinica-norte"), {
    publicPath: "/clinica-norte",
    adminPath: "/clinica-norte/admin",
  });
  assert.equal(inkForHex("#ffffff"), "#1c1915");
  assert.equal(inkForHex("#0c5c45"), "#ffffff");
  assert.equal(whatsappHref("not-a-number", "Hola"), null);
});

test("a business name becomes its public slug and can be opened again", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Clínica Norte" },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.slug, "clinica-norte");
  assert.equal(created.body.calendars.google, "not_connected");
  assert.equal(created.body.automations.delivery, "not_configured");

  const again = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Clínica Norte" },
  });
  assert.equal(again.status, 200);
  assert.equal(again.body.slug, "clinica-norte");
});

test("the business name stops at 99 characters and the description at 150", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "N".repeat(99) },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.name.length, 99);

  const tooLong = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "N".repeat(100) },
  });
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.body.code, "invalid_body");

  const described = await send(`/api/v1/organizations/${created.body.slug}`, {
    method: "PATCH",
    json: { summary: "D".repeat(150) },
  });
  assert.equal(described.status, 200);
  assert.equal(described.body.summary.length, 150);

  const over = await send(`/api/v1/organizations/${created.body.slug}`, {
    method: "PATCH",
    json: { summary: "D".repeat(151) },
  });
  assert.equal(over.status, 400);
  assert.equal(over.body.code, "invalid_body");
});

test("a postal code fills the state and the neighborhood choices", async () => {
  const found = await send("/api/v1/postal-codes/97000");
  assert.equal(found.status, 200);
  assert.equal(found.body.state, "Yucatán");
  assert.equal(found.body.municipality, "Mérida");
  assert.equal(found.body.city, "");
  assert.deepEqual(found.body.neighborhoods, ["Los Cocos", "Mérida Centro"]);

  const cancun = await send("/api/v1/postal-codes/77500");
  assert.equal(cancun.body.city, "Cancún");

  const missing = await send("/api/v1/postal-codes/00000");
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, "unknown_postal_code");

  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Clínica Postal", city: "Mérida" },
  });
  assert.equal(created.status, 400);
  assert.equal(created.body.code, "invalid_body");

  const opened = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Clínica Postal" },
  });
  assert.equal(Object.hasOwn(opened.body, "city"), false);
  assert.equal(Object.hasOwn(opened.body, "location"), false);

  const rejected = await send(`/api/v1/organizations/${opened.body.slug}`, {
    method: "PATCH",
    json: { postalCode: "77500", neighborhood: "Cancún Centro" },
  });
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.code, "invalid_body");
});

test("admin is not a valid business address", async () => {
  const response = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Admin" },
  });
  assert.equal(response.status, 422);
  assert.equal(response.body.code, "invalid_name");
});

test("color and WhatsApp save, and invalid values do not replace them", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Barbería Luna" },
  });
  const slug = created.body.slug;

  const saved = await send(`/api/v1/organizations/${slug}`, {
    method: "PATCH",
    json: { accentColor: "#112233", whatsapp: "9991234567" },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.accentColor, "#112233");
  assert.equal(saved.body.whatsapp, "529991234567");

  const badColor = await send(`/api/v1/organizations/${slug}`, {
    method: "PATCH",
    json: { accentColor: "blue" },
  });
  assert.equal(badColor.status, 400);
  const badPhone = await send(`/api/v1/organizations/${slug}`, {
    method: "PATCH",
    json: { whatsapp: "123" },
  });
  assert.equal(badPhone.status, 422);
  assert.equal(badPhone.body.code, "invalid_whatsapp");
  const unknown = await send(`/api/v1/organizations/${slug}`, {
    method: "PATCH",
    json: { price: 100 },
  });
  assert.equal(unknown.status, 400);

  const current = await send(`/api/v1/organizations/${slug}`);
  assert.equal(current.body.accentColor, "#112233");
  assert.equal(current.body.whatsapp, "529991234567");
});

test("a photo is re-encoded without metadata and stays on that business", async () => {
  const first = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Estudio Río" },
  });
  const second = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Estudio Sol" },
  });
  const withExif = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#336699" },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: "secret-owner" } } })
    .toBuffer();

  const uploaded = await send(`/api/v1/organizations/${first.body.slug}/images`, {
    method: "POST",
    ...multipart(withExif, "image/jpeg", "room.jpg", { alt: "Sala" }),
  });
  assert.equal(uploaded.status, 201);
  assert.equal(uploaded.body.images.length, 1);
  assert.equal(uploaded.body.images[0].alt, "Sala");

  const image = await fetch(`${base}${uploaded.body.images[0].url}`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/jpeg");
  const stored = Buffer.from(await image.arrayBuffer());
  const metadata = await sharp(stored).metadata();
  assert.equal(metadata.exif, undefined);
  assert.equal(stored.includes(Buffer.from("secret-owner")), false);

  const other = await fetch(
    `${base}/api/v1/organizations/${second.body.slug}/images/${uploaded.body.images[0].id}`,
  );
  assert.equal(other.status, 404);

  const textFile = await send(`/api/v1/organizations/${first.body.slug}/images`, {
    method: "POST",
    ...multipart(Buffer.from("hello"), "text/plain", "note.txt"),
  });
  assert.equal(textFile.status, 422);
  assert.equal(textFile.body.code, "invalid_image");
});

test("calendar connection and mail delivery stay unconfigured", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Clases Centro" },
  });
  const slug = created.body.slug;
  const calendar = await send(`/api/v1/organizations/${slug}/calendar-connections`, {
    method: "POST",
    json: { provider: "google" },
  });
  assert.equal(calendar.status, 501);
  assert.equal(calendar.body.code, "calendar_provider_not_configured");

  const saved = await send(`/api/v1/organizations/${slug}`, {
    method: "PATCH",
    json: { emailReminder: true, reminderHoursBefore: 24 },
  });
  assert.equal(saved.body.automations.emailReminder, true);
  assert.equal(saved.body.automations.delivery, "not_configured");
  assert.equal(saved.body.calendars.microsoft, "not_connected");

  const current = await send(`/api/v1/organizations/${slug}/editor`);
  assert.equal(current.body.calendars.google, "not_connected");
  assert.equal(current.body.automations.emailReminder, true);
  assert.equal(current.body.automations.delivery, "not_configured");

  const published = await send(`/api/v1/organizations/${slug}`);
  assert.equal(Object.hasOwn(published.body, "automations"), false);
  assert.equal(Object.hasOwn(published.body, "calendarFeeds"), false);
  assert.equal(Object.hasOwn(published.body, "googleCalendar"), false);
});

test("an oversized upload is rejected", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Patio Norte" },
  });
  const tooBig = Buffer.alloc(2 * 1024 * 1024 + 20, 1);
  const response = await send(`/api/v1/organizations/${created.body.slug}/images`, {
    method: "POST",
    ...multipart(tooBig, "image/jpeg", "big.jpg"),
  });
  assert.equal(response.status, 413);
  assert.equal(response.body.code, "file_too_large");
});

test("a png can be removed from the business page", async () => {
  const created = await send("/api/v1/organizations", {
    method: "POST",
    json: { name: "Taller Sur" },
  });
  const uploaded = await send(`/api/v1/organizations/${created.body.slug}/images`, {
    method: "POST",
    ...multipart(png, "image/png", "dot.png"),
  });
  assert.equal(uploaded.status, 201);
  const imageId = uploaded.body.images[0].id;
  const removed = await send(
    `/api/v1/organizations/${created.body.slug}/images/${imageId}`,
    { method: "DELETE" },
  );
  assert.equal(removed.status, 200);
  assert.equal(removed.body.images.length, 0);
});
