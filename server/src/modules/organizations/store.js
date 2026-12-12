import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { slugify } from "@agendarunacita/contracts";
import { httpError } from "../../http/errors.js";
import { busyIntervals, overlaps } from "./availability.js";

const RESERVED = new Set(["admin", "api", "assets", "health", "nuevo", "empezar"]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function listCalendarFeeds(organization) {
  if (!organization) return [];
  if (Array.isArray(organization.calendarFeeds)) return organization.calendarFeeds;
  const legacy = organization.calendarFeed;
  if (!legacy?.url) return [];
  return [
    {
      id: legacy.id || "legacy",
      url: legacy.url,
      host: legacy.host,
      name: legacy.name || legacy.host,
      account: legacy.account || null,
      checkedAt: legacy.checkedAt,
      events: legacy.events ?? [],
    },
  ];
}

function blank(slug, name) {
  return {
    id: randomUUID(),
    slug,
    name,
    summary: "",
    accentColor: "#0c5c45",
    whatsapp: null,
    images: [],
    automations: {
      emailConfirmation: false,
      emailReminder: false,
      reminderHoursBefore: 24,
    },
    calendarFeeds: [],
    clinics: [],
    google: null,
    bookings: [],
    updatedAt: new Date().toISOString(),
  };
}

function fileBackend(dataDir) {
  const file = path.join(dataDir, "organizations.json");
  const imageRoot = path.resolve(dataDir, "images");

  function imageFile(slug, id, ext) {
    const full = path.resolve(imageRoot, slug, `${id}.${ext}`);
    if (!full.startsWith(`${imageRoot}${path.sep}`)) {
      throw httpError(404, "not_found", "Not Found");
    }
    return full;
  }

  return {
    async readAll() {
      try {
        const parsed = JSON.parse(await readFile(file, "utf8"));
        return Array.isArray(parsed) ? parsed : [];
      } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
      }
    },
    async writeAll(rows) {
      await mkdir(dataDir, { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify(rows));
      await rename(temporary, file);
    },
    async saveImage(slug, id, ext, buffer) {
      const destination = imageFile(slug, id, ext);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, buffer);
    },
    async deleteImage(slug, id, ext) {
      await rm(imageFile(slug, id, ext), { force: true });
    },
    async loadImage(slug, id, ext) {
      return readFile(imageFile(slug, id, ext));
    },
  };
}

export function createOrganizationStore(dataDir, backend) {
  const io = backend ?? fileBackend(dataDir);
  let chain = Promise.resolve();

  function enqueue(task) {
    const run = chain.then(task, task);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function readAll() {
    return io.readAll();
  }

  async function writeAll(rows) {
    for (const row of rows) {
      delete row.city;
      delete row.location;
    }
    await io.writeAll(rows);
  }

  return {
    async create({ name, slug }) {
      return enqueue(async () => {
        const rows = await readAll();
        const trimmed = name.trim();
        const sameName = rows.find((row) => row.name.toLowerCase() === trimmed.toLowerCase());
        if (!slug && sameName) return { created: false, organization: sameName };

        let finalSlug = slug || slugify(trimmed);
        if (!finalSlug || !SLUG.test(finalSlug) || RESERVED.has(finalSlug)) {
          throw httpError(422, "invalid_name", "Choose a name that can become a web address.");
        }
        const taken = rows.find((row) => row.slug === finalSlug);
        if (taken) {
          if (taken.name.toLowerCase() === trimmed.toLowerCase()) {
            return { created: false, organization: taken };
          }
          throw httpError(409, "slug_taken", "That address is already used.");
        }
        if (!slug) {
          const base = finalSlug;
          let suffix = 2;
          while (rows.some((row) => row.slug === finalSlug)) {
            finalSlug = `${base}-${suffix}`;
            suffix += 1;
          }
        }

        const organization = blank(finalSlug, trimmed);
        rows.push(organization);
        await writeAll(rows);
        return { created: true, organization };
      });
    },

    async findBySlug(slug) {
      const rows = await readAll();
      return rows.find((row) => row.slug === slug) ?? null;
    },

    async update(slug, changes) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        if (changes.name !== undefined) organization.name = changes.name.trim();
        delete organization.city;
        delete organization.location;
        if (changes.summary !== undefined) organization.summary = changes.summary.trim();
        if (changes.accentColor !== undefined) {
          organization.accentColor = changes.accentColor.toLowerCase();
        }
        if (changes.whatsapp !== undefined) organization.whatsapp = changes.whatsapp;
        if (changes.emailConfirmation !== undefined) {
          organization.automations.emailConfirmation = changes.emailConfirmation;
        }
        if (changes.emailReminder !== undefined) {
          organization.automations.emailReminder = changes.emailReminder;
        }
        if (changes.reminderHoursBefore !== undefined) {
          organization.automations.reminderHoursBefore = changes.reminderHoursBefore;
        }
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async addCalendarFeed(slug, feed) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const feeds = listCalendarFeeds(organization).map((item) => ({ ...item }));
        const index = feeds.findIndex((item) => item.url === feed.url);
        if (index >= 0) {
          const id = feeds[index].id && feeds[index].id !== "legacy" ? feeds[index].id : randomUUID();
          feeds[index] = { ...feeds[index], ...feed, id };
        } else if (feeds.length >= 3) {
          throw httpError(422, "too_many_calendars", "This page can hold 3 calendars.");
        } else {
          feeds.push({ ...feed, id: randomUUID() });
        }
        organization.calendarFeeds = feeds;
        delete organization.calendarFeed;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async saveCalendarFeeds(slug, feeds) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        organization.calendarFeeds = feeds;
        delete organization.calendarFeed;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async removeCalendarFeed(slug, feedId) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const current = listCalendarFeeds(organization);
        const feeds = current.filter((item) => item.id !== feedId);
        if (feeds.length === current.length) throw httpError(404, "not_found", "Not Found");
        organization.calendarFeeds = feeds;
        delete organization.calendarFeed;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async book(slug, booking) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const start = Date.parse(booking.start);
        const end = Date.parse(booking.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
          throw httpError(400, "invalid_body", "The request fields are not valid.");
        }
        if (end <= Date.now()) throw httpError(409, "hour_past", "That hour has already passed.");
        const clinics = organization.clinics ?? [];
        if (clinics.length === 0) {
          throw httpError(422, "clinic_required", "Add a clinic before opening the calendar.");
        }
        const clinic = clinics.find((item) => item.id === booking.clinicId);
        if (!clinic) throw httpError(422, "unknown_clinic", "Choose a clinic.");
        const clinicId = clinic.id;
        const busy = [...busyIntervals(organization, clinicId), ...(booking.extraBusy ?? [])];
        if (overlaps(booking.start, booking.end, busy)) {
          throw httpError(409, "hour_busy", "That hour is already busy.");
        }
        const saved = {
          id: randomUUID(),
          start: new Date(start).toISOString(),
          end: new Date(end).toISOString(),
          name: booking.name,
          phone: booking.phone,
          clinicId,
          createdAt: new Date().toISOString(),
        };
        organization.bookings = [...(organization.bookings ?? []), saved];
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return saved;
      });
    },

    async removeBooking(slug, bookingId) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const bookings = organization.bookings ?? [];
        if (!bookings.some((booking) => booking.id === bookingId)) {
          throw httpError(404, "not_found", "Not Found");
        }
        organization.bookings = bookings.filter((booking) => booking.id !== bookingId);
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async setBookingGoogleEvents(slug, bookingId, googleEvents) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const booking = (organization.bookings ?? []).find((item) => item.id === bookingId);
        if (!booking) throw httpError(404, "not_found", "Not Found");
        booking.googleEvents = googleEvents;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async setClinics(slug, clinics) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        organization.clinics = clinics;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async setGoogleConnection(slug, connection) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        organization.google = connection;
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async addImage(slug, { buffer, ext, contentType, alt }) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        if (organization.images.length >= 6) {
          throw httpError(422, "too_many_images", "This page can hold 6 images.");
        }
        const id = randomUUID();
        await io.saveImage(slug, id, ext, buffer, contentType);
        organization.images.push({ id, ext, contentType, alt });
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        return organization;
      });
    },

    async removeImage(slug, imageId) {
      return enqueue(async () => {
        const rows = await readAll();
        const organization = rows.find((row) => row.slug === slug);
        if (!organization) throw httpError(404, "not_found", "Not Found");
        const image = organization.images.find((item) => item.id === imageId);
        if (!image) throw httpError(404, "not_found", "Not Found");
        organization.images = organization.images.filter((item) => item.id !== imageId);
        organization.updatedAt = new Date().toISOString();
        await writeAll(rows);
        await io.deleteImage(slug, image.id, image.ext);
        return organization;
      });
    },

    async readImage(slug, imageId) {
      const organization = await this.findBySlug(slug);
      const image = organization?.images.find((item) => item.id === imageId);
      if (!image) return null;
      return {
        buffer: await io.loadImage(slug, image.id, image.ext),
        contentType: image.contentType,
      };
    },
  };
}
