import { randomBytes } from "node:crypto";
import { httpError } from "../../http/errors.js";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR_URL = "https://www.googleapis.com/calendar/v3";
const SCOPE = [
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.events.owned",
].join(" ");

export function preferredCalendars(calendars) {
  return calendars
    .filter(
      (calendar) =>
        calendar.accessRole === "owner" && /agenda tu cita/i.test(calendar.name ?? ""),
    )
    .slice(0, 3)
    .map((calendar) => ({ id: calendar.id, name: calendar.name }));
}

function eventBody(booking) {
  return {
    summary: `Cita · ${booking.name}`.slice(0, 200),
    description: booking.phone ? `Teléfono: ${booking.phone}` : "",
    start: { dateTime: booking.start, timeZone: "America/Mexico_City" },
    end: { dateTime: booking.end, timeZone: "America/Mexico_City" },
  };
}

export function createGoogleCalendar(config = {}, fetchImpl = globalThis.fetch) {
  const clientId = config.googleClientId ?? "";
  const clientSecret = config.googleClientSecret ?? "";
  const redirectUri = config.googleRedirectUri || "http://127.0.0.1:5173/api/v1/google/callback";
  const configured = Boolean(clientId && clientSecret);
  const pending = new Map();
  const accessCache = new Map();

  function rememberState(state, slug) {
    pending.set(state, { slug, expires: Date.now() + 10 * 60 * 1000 });
  }

  function consumeState(state) {
    const saved = pending.get(state);
    pending.delete(state);
    if (!saved || saved.expires < Date.now()) return null;
    return saved.slug;
  }

  function authorizationUrl(state) {
    const url = new URL(AUTH_URL);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", SCOPE);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent select_account");
    url.searchParams.set("state", state);
    return url.href;
  }

  async function tokenRequest(params) {
    let response;
    try {
      response = await fetchImpl(TOKEN_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params),
      });
    } catch {
      throw httpError(502, "google_unreachable", "Google could not be reached.");
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw httpError(502, "google_unreachable", "Google did not accept the permission request.");
    }
    return body;
  }

  async function exchangeCode(code) {
    const body = await tokenRequest({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    });
    if (!body.refresh_token) {
      throw httpError(502, "google_unreachable", "Google did not return a saved permission.");
    }
    return body.refresh_token;
  }

  async function accessToken(refreshToken) {
    const cached = accessCache.get(refreshToken);
    if (cached && cached.expiresAt > Date.now() + 30_000) return cached.token;
    const body = await tokenRequest({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });
    accessCache.set(refreshToken, {
      token: body.access_token,
      expiresAt: Date.now() + Number(body.expires_in ?? 3600) * 1000,
    });
    return body.access_token;
  }

  async function calendarRequest(refreshToken, path, options = {}) {
    const token = await accessToken(refreshToken);
    let response;
    try {
      response = await fetchImpl(`${CALENDAR_URL}${path}`, {
        ...options,
        headers: {
          authorization: `Bearer ${token}`,
          "content-type": "application/json",
          ...(options.headers ?? {}),
        },
      });
    } catch {
      throw httpError(502, "google_unreachable", "Google could not be reached.");
    }
    if (response.status === 204 || response.status === 404 || response.status === 410) {
      return null;
    }
    const body = await response.json().catch(() => ({}));
    if (response.status === 403) {
      throw httpError(
        403,
        "google_calendar_forbidden",
        "This Google account does not own that calendar.",
      );
    }
    if (!response.ok) {
      throw httpError(502, "google_unreachable", "Google could not update the calendar.");
    }
    return body;
  }

  async function listCalendars(refreshToken) {
    const calendars = [];
    let pageToken = "";
    do {
      const query = new URLSearchParams({ maxResults: "250", showHidden: "true" });
      if (pageToken) query.set("pageToken", pageToken);
      const body = await calendarRequest(refreshToken, `/users/me/calendarList?${query}`);
      for (const item of body?.items ?? []) {
        calendars.push({
          id: item.id,
          name: item.summary || item.id,
          accessRole: item.accessRole || "reader",
          primary: Boolean(item.primary),
        });
      }
      pageToken = body?.nextPageToken || "";
    } while (pageToken);
    return calendars;
  }

  function accountFrom(calendars) {
    return calendars.find((calendar) => calendar.primary)?.id ?? null;
  }

  function busyInterval(event) {
    if (!event || event.status === "cancelled" || event.transparency === "transparent") return null;
    if (event.start?.dateTime && event.end?.dateTime) {
      return { start: event.start.dateTime, end: event.end.dateTime };
    }
    if (event.start?.date && event.end?.date) {
      return {
        start: `${event.start.date}T00:00:00-06:00`,
        end: `${event.end.date}T00:00:00-06:00`,
      };
    }
    return null;
  }

  async function listBusy(refreshToken, calendarId, timeMin, timeMax) {
    const intervals = [];
    let pageToken = "";
    do {
      const query = new URLSearchParams({
        timeMin,
        timeMax,
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
        fields: "items(status,transparency,start,end),nextPageToken",
      });
      if (pageToken) query.set("pageToken", pageToken);
      const body = await calendarRequest(
        refreshToken,
        `/calendars/${encodeURIComponent(calendarId)}/events?${query}`,
      );
      for (const event of body?.items ?? []) {
        const interval = busyInterval(event);
        if (interval) intervals.push(interval);
      }
      pageToken = body?.nextPageToken || "";
    } while (pageToken);
    return intervals;
  }

  async function createEvent(refreshToken, calendarId, booking) {
    const created = await calendarRequest(
      refreshToken,
      `/calendars/${encodeURIComponent(calendarId)}/events`,
      { method: "POST", body: JSON.stringify(eventBody(booking)) },
    );
    if (!created?.id) {
      throw httpError(502, "google_unreachable", "Google did not create the appointment.");
    }
    return created;
  }

  async function updateEvent(refreshToken, calendarId, eventId, booking) {
    await calendarRequest(
      refreshToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "PATCH", body: JSON.stringify(eventBody(booking)) },
    );
  }

  async function deleteEvent(refreshToken, calendarId, eventId) {
    await calendarRequest(
      refreshToken,
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE" },
    );
  }

  return {
    configured,
    redirectUri,
    rememberState,
    consumeState,
    authorizationUrl,
    exchangeCode,
    listCalendars,
    listBusy,
    accountFrom,
    createEvent,
    updateEvent,
    deleteEvent,
    newState() {
      return randomBytes(24).toString("hex");
    },
  };
}
