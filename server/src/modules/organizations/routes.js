import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { formatPlace } from "@agendarunacita/contracts";
import { httpError } from "../../http/errors.js";
import { dayWindow, describeSlots, slotsForDate } from "./availability.js";
import { loadCalendarLink, normalizeCalendarUrl } from "./calendar.js";
import { preferredCalendars } from "./google.js";
import { normalizeUpload } from "./images.js";
import {
  bookingSchema,
  calendarFeedSchema,
  calendarSchema,
  googleCalendarsSchema,
  clinicsSchema,
  createSchema,
  normalizePhone,
  normalizeWhatsapp,
  patchSchema,
  readImageUpload,
} from "./schema.js";
import { listCalendarFeeds } from "./store.js";

const IMAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toImageBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  if (Array.isArray(value) || value?.type === "Buffer") {
    return Buffer.from(value.data ?? value);
  }
  if (typeof value === "string") return Buffer.from(value, "base64");
  return Buffer.from(value);
}

function calendarViews(organization) {
  const now = Date.now();
  const until = now + 30 * 24 * 60 * 60 * 1000;
  return listCalendarFeeds(organization).map((feed) => {
    const events = (feed.events ?? [])
      .filter((event) => Date.parse(event.end) > now && Date.parse(event.start) < until)
      .sort((left, right) => left.start.localeCompare(right.start))
      .slice(0, 12);
    return {
      id: feed.id,
      name: feed.name || feed.host,
      account: feed.account || null,
      host: feed.host,
      status: "connected",
      checkedAt: feed.checkedAt,
      events,
    };
  });
}

function publicProfile(organization) {
  return {
    slug: organization.slug,
    name: organization.name,
    summary: organization.summary,
    accentColor: organization.accentColor,
    whatsapp: organization.whatsapp,
    images: organization.images.map((image) => ({
      id: image.id,
      url: `/api/v1/organizations/${organization.slug}/images/${image.id}`,
      alt: image.alt,
    })),
    clinics: (organization.clinics ?? []).map((clinic) => ({
      id: clinic.id,
      name: clinic.name,
      place: clinic.place,
    })),
  };
}

function toPublic(organization, googleConfigured) {
  const connected = Boolean(organization.google?.refreshToken);
  return {
    slug: organization.slug,
    name: organization.name,
    clinics: (organization.clinics ?? []).map((clinic) => ({
      id: clinic.id,
      name: clinic.name,
      place: clinic.place,
      postalCode: clinic.postalCode,
      state: clinic.state,
      municipality: clinic.municipality,
      city: clinic.city ?? "",
      neighborhood: clinic.neighborhood,
    })),
    summary: organization.summary,
    accentColor: organization.accentColor,
    whatsapp: organization.whatsapp,
    images: organization.images.map((image) => ({
      id: image.id,
      url: `/api/v1/organizations/${organization.slug}/images/${image.id}`,
      alt: image.alt,
    })),
    calendars: {
      google: connected ? "connected" : "not_connected",
      microsoft: "not_connected",
    },
    googleCalendar: connected
      ? {
          status: "connected",
          account: organization.google.account ?? null,
        }
      : {
          status: googleConfigured ? "not_connected" : "not_configured",
          account: null,
        },
    calendarFeeds: calendarViews(organization),
    automations: {
      emailConfirmation: organization.automations.emailConfirmation,
      emailReminder: organization.automations.emailReminder,
      reminderHoursBefore: organization.automations.reminderHoursBefore,
      delivery: "not_configured",
    },
  };
}

function parse(schema, body) {
  const parsed = schema.safeParse(body ?? {});
  if (!parsed.success) {
    throw httpError(400, "invalid_body", "The request fields are not valid.");
  }
  return parsed.data;
}

function publicBookings(organization) {
  return [...(organization?.bookings ?? [])]
    .sort((left, right) => left.start.localeCompare(right.start))
    .map(({ googleEvents: _googleEvents, ...booking }) => booking);
}

async function publishBooking(google, organization, booking) {
  let selected = organization.google?.calendars ?? [];
  if (booking.clinicId) {
    const clinic = (organization.clinics ?? []).find((item) => item.id === booking.clinicId);
    selected = clinic?.calendarId ? [{ id: clinic.calendarId }] : [];
  }
  if (!google?.configured || !organization.google?.refreshToken || selected.length === 0) return [];
  const created = [];
  try {
    for (const calendar of selected) {
      const event = await google.createEvent(organization.google.refreshToken, calendar.id, booking);
      created.push({ calendarId: calendar.id, eventId: event.id });
    }
    return created;
  } catch (error) {
    for (const link of created) {
      await google.deleteEvent(organization.google.refreshToken, link.calendarId, link.eventId);
    }
    throw error;
  }
}

function tokenMatches(expected, presented) {
  const left = createHash("sha256").update(String(expected)).digest();
  const right = createHash("sha256").update(String(presented)).digest();
  return timingSafeEqual(left, right);
}

function isPublicOrganizationRoute(req) {
  const path = req.path;
  if (req.method === "GET" && /^\/[^/]+$/.test(path)) return true;
  if (req.method === "GET" && /^\/[^/]+\/images\/[^/]+$/.test(path)) return true;
  if (req.method === "GET" && /^\/[^/]+\/availability$/.test(path)) return true;
  if (req.method === "POST" && /^\/[^/]+\/bookings$/.test(path)) return true;
  return false;
}

export function mountOrganizations(
  app,
  {
    organizations,
    readCalendar = loadCalendarLink,
    google,
    postal,
    publicOrigin = "http://127.0.0.1:5173",
    adminToken = "",
    requireAdmin = false,
  },
) {
  const router = Router();
  const googleConfigured = Boolean(google?.configured);
  const present = (organization) => toPublic(organization, googleConfigured);

  router.use((req, _res, next) => {
    if (!requireAdmin || isPublicOrganizationRoute(req)) {
      next();
      return;
    }
    const header = String(req.headers.authorization ?? "");
    const presented = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
    if (!adminToken || !tokenMatches(adminToken, presented)) {
      next(httpError(401, "admin_required", "Sign in to change this page."));
      return;
    }
    next();
  });

  app.get("/api/v1/google/callback", async (req, res) => {
    const slug = google?.consumeState(String(req.query.state ?? ""));
    const adminPath = slug ? `${publicOrigin}/${slug}/admin` : publicOrigin;
    if (!slug || !req.query.code) {
      res.redirect(`${adminPath}?google=denied`);
      return;
    }
    try {
      const refreshToken = await google.exchangeCode(String(req.query.code));
      const listed = await google.listCalendars(refreshToken);
      await organizations().setGoogleConnection(slug, {
        refreshToken,
        account: google.accountFrom(listed),
        calendars: preferredCalendars(listed),
      });
      const current = await organizations().findBySlug(slug);
      for (const booking of current?.bookings ?? []) {
        if (booking.googleEvents?.length) continue;
        const links = await publishBooking(google, current, booking);
        if (links.length > 0) {
          await organizations().setBookingGoogleEvents(slug, booking.id, links);
          booking.googleEvents = links;
        }
      }
      res.redirect(adminPath);
    } catch {
      const connected = await organizations().findBySlug(slug);
      res.redirect(
        connected?.google?.refreshToken ? `${adminPath}?google=partial` : `${adminPath}?google=denied`,
      );
    }
  });

  router.param("slug", (_req, _res, next, slug) => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 60) {
      next(httpError(404, "not_found", "Not Found"));
      return;
    }
    next();
  });

  router.post("/", async (req, res) => {
    const input = parse(createSchema, req.body);
    const result = await organizations().create(input);
    res.status(result.created ? 201 : 200).json(present(result.organization));
  });

  router.get("/:slug/images/:imageId", async (req, res) => {
    if (!IMAGE_ID.test(req.params.imageId)) {
      throw httpError(404, "not_found", "Not Found");
    }
    const image = await organizations().readImage(req.params.slug, req.params.imageId);
    if (!image) throw httpError(404, "not_found", "Not Found");
    const bytes = toImageBuffer(image.buffer);
    res.status(200);
    res.setHeader("Content-Type", image.contentType);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("Content-Length", String(bytes.length));
    res.end(bytes);
  });

  router.post("/:slug/images", async (req, res) => {
    const upload = await readImageUpload(req);
    const normalized = await normalizeUpload(upload.buffer);
    if (!normalized) {
      throw httpError(422, "invalid_image", "Use a JPEG, PNG, or WebP image.");
    }
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    const organization = await organizations().addImage(req.params.slug, {
      ...normalized,
      alt: upload.alt || current.name,
    });
    res.status(201).json(present(organization));
  });

  router.delete("/:slug/images/:imageId", async (req, res) => {
    if (!IMAGE_ID.test(req.params.imageId)) {
      throw httpError(404, "not_found", "Not Found");
    }
    const organization = await organizations().removeImage(req.params.slug, req.params.imageId);
    res.json(present(organization));
  });

  router.get("/:slug/google/start", async (req, res) => {
    if (!googleConfigured) {
      throw httpError(
        503,
        "google_not_configured",
        "Google Calendar credentials are not configured.",
      );
    }
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    const state = google.newState();
    google.rememberState(state, req.params.slug);
    res.redirect(google.authorizationUrl(state));
  });

  router.get("/:slug/google/calendars", async (req, res) => {
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    if (!current.google?.refreshToken) {
      throw httpError(409, "google_not_connected", "Google Calendar is not connected.");
    }
    const listed = await google.listCalendars(current.google.refreshToken);
    const selected = new Set((current.google.calendars ?? []).map((calendar) => calendar.id));
    const clinicByCalendar = new Map(
      (current.clinics ?? [])
        .filter((clinic) => clinic.calendarId)
        .map((clinic) => [clinic.calendarId, clinic.id]),
    );
    res.json({
      calendars: listed.map((calendar) => ({
        id: calendar.id,
        name: calendar.name,
        accessRole: calendar.accessRole,
        selected: selected.has(calendar.id),
        clinicId: clinicByCalendar.get(calendar.id) ?? null,
      })),
    });
  });

  router.put("/:slug/google/calendars", async (req, res) => {
    const { ids } = parse(googleCalendarsSchema, req.body);
    const current = await organizations().findBySlug(req.params.slug);
    if (!current?.google?.refreshToken) {
      throw httpError(409, "google_not_connected", "Google Calendar is not connected.");
    }
    const listed = await google.listCalendars(current.google.refreshToken);
    const chosen = ids.map((id) => listed.find((calendar) => calendar.id === id));
    if (chosen.some((calendar) => !calendar)) {
      throw httpError(422, "invalid_calendar", "Choose a calendar from this Google account.");
    }
    if (chosen.some((calendar) => calendar.accessRole !== "owner")) {
      throw httpError(403, "google_calendar_forbidden", "This Google account does not own that calendar.");
    }
    const organization = await organizations().setGoogleConnection(req.params.slug, {
      ...current.google,
      calendars: chosen.map((calendar) => ({ id: calendar.id, name: calendar.name })),
    });
    for (const booking of organization.bookings ?? []) {
      if (booking.googleEvents?.length) {
        for (const link of booking.googleEvents) {
          await google.updateEvent(organization.google.refreshToken, link.calendarId, link.eventId, booking);
        }
        continue;
      }
      const links = await publishBooking(google, organization, booking);
      if (links.length > 0) await organizations().setBookingGoogleEvents(req.params.slug, booking.id, links);
    }
    res.json(present(await organizations().findBySlug(req.params.slug)));
  });

  router.delete("/:slug/google", async (req, res) => {
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    res.json(present(await organizations().setGoogleConnection(req.params.slug, null)));
  });

  router.post("/:slug/calendar-connections", async (req, res) => {
    parse(calendarSchema, req.body);
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    throw httpError(
      501,
      "calendar_provider_not_configured",
      "Calendar connection is not configured.",
    );
  });

  router.post("/:slug/calendar-feed", async (req, res) => {
    const { url } = parse(calendarFeedSchema, req.body);
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    const normalized = normalizeCalendarUrl(url).href;
    const feeds = listCalendarFeeds(current);
    if (feeds.length >= 3 && !feeds.some((feed) => feed.url === normalized)) {
      throw httpError(422, "too_many_calendars", "This page can hold 3 calendars.");
    }
    const feed = await readCalendar(url);
    const organization = await organizations().addCalendarFeed(req.params.slug, {
      url: feed.requestedUrl ?? normalized,
      host: feed.host,
      name: feed.name || feed.host,
      account: feed.account || null,
      checkedAt: feed.checkedAt,
      events: feed.events,
    });
    res.json(present(organization));
  });

  router.delete("/:slug/calendar-feed/:feedId", async (req, res) => {
    const organization = await organizations().removeCalendarFeed(
      req.params.slug,
      req.params.feedId,
    );
    res.json(present(organization));
  });

  router.put("/:slug/clinics", async (req, res) => {
    const { clinics: input } = parse(clinicsSchema, req.body);
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    let owned = null;
    if (input.some((clinic) => clinic.calendarId)) {
      if (!current.google?.refreshToken || !google?.listCalendars) {
        throw httpError(409, "google_not_connected", "Google Calendar is not connected.");
      }
      owned = await google.listCalendars(current.google.refreshToken);
    }
    const usedCalendars = new Set();
    const usedNames = new Set();
    const clinics = [];
    for (const clinic of input) {
      const found = await Promise.resolve(postal.lookup(clinic.postalCode));
      if (!found) {
        throw httpError(422, "unknown_postal_code", "That postal code is not in the Mexican catalog.");
      }
      if (!found.neighborhoods.includes(clinic.neighborhood)) {
        throw httpError(422, "unknown_neighborhood", "Choose a neighborhood for that postal code.");
      }
      const calendarId = clinic.calendarId || null;
      if (calendarId) {
        const calendar = owned.find((item) => item.id === calendarId);
        if (!calendar) {
          throw httpError(422, "invalid_calendar", "Choose a calendar from this Google account.");
        }
        if (calendar.accessRole !== "owner") {
          throw httpError(403, "google_calendar_forbidden", "This Google account does not own that calendar.");
        }
        if (usedCalendars.has(calendarId)) {
          throw httpError(422, "calendar_already_used", "That calendar is already used by another clinic.");
        }
        usedCalendars.add(calendarId);
      }
      const name = clinic.name || clinic.neighborhood;
      const key = name.toLocaleLowerCase("es-MX");
      if (usedNames.has(key)) {
        throw httpError(422, "duplicate_clinic", "Each clinic needs its own name.");
      }
      usedNames.add(key);
      const location = {
        neighborhood: clinic.neighborhood,
        city: found.city,
        municipality: found.municipality,
        state: found.state,
      };
      clinics.push({
        id: clinic.id ?? randomUUID(),
        name,
        postalCode: found.postalCode,
        state: found.state,
        municipality: found.municipality,
        city: found.city,
        neighborhood: clinic.neighborhood,
        place: formatPlace(location),
        calendarId,
      });
    }
    res.json(present(await organizations().setClinics(req.params.slug, clinics)));
  });

  router.get("/:slug/availability", async (req, res) => {
    const date = String(req.query.date ?? "");
    const organization = await organizations().findBySlug(req.params.slug);
    if (!organization) throw httpError(404, "not_found", "Not Found");
    if (!slotsForDate(date)) throw httpError(400, "invalid_body", "The request fields are not valid.");
    const clinics = organization.clinics ?? [];
    if (clinics.length === 0) {
      res.json({ date, slots: [] });
      return;
    }
    const requested = String(req.query.clinicId ?? "");
    const clinic = clinics.find((item) => item.id === requested) ?? null;
    if (!clinic) {
      throw httpError(422, "unknown_clinic", "Choose a clinic.");
    }
    let extraBusy = [];
    if (clinic?.calendarId && google?.listBusy && organization.google?.refreshToken) {
      const window = dayWindow(date);
      extraBusy = await google.listBusy(
        organization.google.refreshToken,
        clinic.calendarId,
        window.start,
        window.end,
      );
    }
    const slots = describeSlots(date, organization, new Date(), clinic?.id ?? null, extraBusy);
    res.json({ date, slots });
  });

  router.get("/:slug/bookings", async (req, res) => {
    const organization = await organizations().findBySlug(req.params.slug);
    if (!organization) throw httpError(404, "not_found", "Not Found");
    res.json({ bookings: publicBookings(organization) });
  });

  router.post("/:slug/bookings", async (req, res) => {
    const input = parse(bookingSchema, req.body);
    const organization = await organizations().findBySlug(req.params.slug);
    if (!organization) throw httpError(404, "not_found", "Not Found");
    const clinics = organization.clinics ?? [];
    if (clinics.length === 0) {
      throw httpError(422, "clinic_required", "Add a clinic before opening the calendar.");
    }
    const start = new Date(input.start);
    const clinic = clinics.find((item) => item.id === input.clinicId) ?? null;
    if (!clinic) {
      throw httpError(422, "unknown_clinic", "Choose a clinic.");
    }
    let extraBusy = [];
    if (clinic?.calendarId && google?.listBusy && organization.google?.refreshToken) {
      extraBusy = await google.listBusy(
        organization.google.refreshToken,
        clinic.calendarId,
        start.toISOString(),
        new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
      );
    }
    const saved = await organizations().book(req.params.slug, {
      start: start.toISOString(),
      end: new Date(start.getTime() + 60 * 60 * 1000).toISOString(),
      name: input.name,
      phone: normalizePhone(input.phone),
      clinicId: clinic?.id,
      extraBusy,
    });
    try {
      const links = await publishBooking(google, organization, saved);
      if (links.length > 0) await organizations().setBookingGoogleEvents(req.params.slug, saved.id, links);
    } catch (error) {
      await organizations().removeBooking(req.params.slug, saved.id);
      throw error;
    }
    res.status(201).json({
      id: saved.id,
      start: saved.start,
      end: saved.end,
      status: "booked",
    });
  });

  router.delete("/:slug/bookings/:bookingId", async (req, res) => {
    if (!IMAGE_ID.test(req.params.bookingId)) throw httpError(404, "not_found", "Not Found");
    const current = await organizations().findBySlug(req.params.slug);
    if (!current) throw httpError(404, "not_found", "Not Found");
    const booking = (current.bookings ?? []).find((item) => item.id === req.params.bookingId);
    if (!booking) throw httpError(404, "not_found", "Not Found");
    if (google?.configured && current.google?.refreshToken) {
      for (const link of booking.googleEvents ?? []) {
        await google.deleteEvent(current.google.refreshToken, link.calendarId, link.eventId);
      }
    }
    const organization = await organizations().removeBooking(req.params.slug, req.params.bookingId);
    res.json({ bookings: publicBookings(organization) });
  });

  router.get("/:slug/editor", async (req, res) => {
    const organization = await organizations().findBySlug(req.params.slug);
    if (!organization) throw httpError(404, "not_found", "Not Found");
    res.json(present(organization));
  });

  router.get("/:slug", async (req, res) => {
    const organization = await organizations().findBySlug(req.params.slug);
    if (!organization) throw httpError(404, "not_found", "Not Found");
    res.json(publicProfile(organization));
  });

  router.patch("/:slug", async (req, res) => {
    const changes = parse(patchSchema, req.body);
    if (Object.keys(changes).length === 0) {
      throw httpError(400, "invalid_body", "The request fields are not valid.");
    }
    if (changes.whatsapp !== undefined) {
      changes.whatsapp = normalizeWhatsapp(changes.whatsapp);
    }
    const organization = await organizations().update(req.params.slug, changes);
    res.json(present(organization));
  });

  app.use("/api/v1/organizations", router);
}
