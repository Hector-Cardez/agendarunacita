import { lookup as dnsLookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { httpError } from "../../http/errors.js";

const WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BYTES = 1_000_000;
const MAX_EVENTS = 40;
const ZONE = "America/Mexico_City";

const blocked = new BlockList();
blocked.addSubnet("0.0.0.0", 8, "ipv4");
blocked.addSubnet("10.0.0.0", 8, "ipv4");
blocked.addSubnet("100.64.0.0", 10, "ipv4");
blocked.addSubnet("127.0.0.0", 8, "ipv4");
blocked.addSubnet("169.254.0.0", 16, "ipv4");
blocked.addSubnet("172.16.0.0", 12, "ipv4");
blocked.addSubnet("192.0.0.0", 24, "ipv4");
blocked.addSubnet("192.0.2.0", 24, "ipv4");
blocked.addSubnet("192.168.0.0", 16, "ipv4");
blocked.addSubnet("198.18.0.0", 15, "ipv4");
blocked.addSubnet("198.51.100.0", 24, "ipv4");
blocked.addSubnet("203.0.113.0", 24, "ipv4");
blocked.addSubnet("224.0.0.0", 4, "ipv4");
blocked.addSubnet("240.0.0.0", 4, "ipv4");
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");
blocked.addSubnet("fc00::", 7, "ipv6");
blocked.addSubnet("fe80::", 10, "ipv6");
blocked.addSubnet("2001:db8::", 32, "ipv6");

function invalid(code = "invalid_calendar_link") {
  const message =
    code === "calendar_private_address"
      ? "That calendar link points at a private address."
      : code === "calendar_unreachable"
        ? "The calendar link could not be opened."
        : code === "calendar_not_public"
          ? "Google did not publish that calendar file. Paste the secret iCal address."
          : "That link is not a readable iCal calendar.";
  return httpError(422, code, message);
}

function googleCalendarId(url) {
  const source = url.searchParams.get("src");
  if (source?.includes("@")) return source;
  const cid = url.searchParams.get("cid");
  if (!cid) return null;
  const normalized = cid.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const id = Buffer.from(padded, "base64").toString("utf8").trim();
  return id.includes("@") && !id.includes("\u0000") ? id : null;
}

function asGoogleFeed(id) {
  return new URL(
    `https://calendar.google.com/calendar/ical/${encodeURIComponent(id)}/public/basic.ics`,
  );
}

export function normalizeCalendarUrl(input) {
  let raw = String(input ?? "").trim();
  if (raw.toLowerCase().startsWith("webcal://")) raw = `https://${raw.slice("webcal://".length)}`;
  if (/^[^\s/:@]+@[^\s/:@]+\.[^\s/:@]+$/.test(raw)) raw = asGoogleFeed(raw).href;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw invalid();
  }
  if (url.username || url.password) throw invalid();
  const googleId = googleCalendarId(url);
  if (googleId && !url.pathname.includes("/ical/")) url = asGoogleFeed(googleId);
  if (url.protocol !== "https:" || url.username || url.password || url.port) throw invalid();
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw invalid("calendar_private_address");
  }
  url.hostname = host;
  url.hash = "";
  return url;
}

function blockedAddress(address) {
  let value = address.toLowerCase();
  if (value.startsWith("::ffff:")) {
    const mapped = value.slice("::ffff:".length);
    if (isIP(mapped) === 4) value = mapped;
  }
  const family = isIP(value);
  if (family === 0) return true;
  return blocked.check(value, family === 4 ? "ipv4" : "ipv6");
}

async function assertPublic(url, lookup) {
  if (isIP(url.hostname)) {
    if (blockedAddress(url.hostname)) throw invalid("calendar_private_address");
    return;
  }
  let records;
  try {
    records = await lookup(url.hostname, { all: true, verbatim: true });
  } catch {
    throw invalid("calendar_unreachable");
  }
  if (!records?.length || records.some((record) => blockedAddress(record.address))) {
    throw invalid("calendar_private_address");
  }
}

function unfold(text) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function unescapeText(value) {
  return value
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .replace(/[\u0000-\u001F]/g, "")
    .trim()
    .slice(0, 120);
}

function property(line) {
  const split = line.indexOf(":");
  if (split <= 0) return null;
  const meta = line.slice(0, split);
  const value = line.slice(split + 1).trim();
  const [name, ...params] = meta.split(";");
  const parsed = {};
  for (const param of params) {
    const eq = param.indexOf("=");
    if (eq > 0) parsed[param.slice(0, eq).toUpperCase()] = param.slice(eq + 1);
  }
  return { name: name.toUpperCase(), value, params: parsed };
}

function zonedToUtc(year, month, day, hour, minute, second, timeZone) {
  let utc = Date.UTC(year, month - 1, day, hour, minute, second);
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = Object.fromEntries(
      format.formatToParts(new Date(utc)).map((part) => [part.type, part.value]),
    );
    const shown = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    const wanted = Date.UTC(year, month - 1, day, hour, minute, second);
    const delta = wanted - shown;
    if (delta === 0) break;
    utc += delta;
  }
  return utc;
}

function parseStamp(value, params, fallbackZone) {
  const match = value.match(/^(\d{8})(?:T(\d{6})(Z)?)?$/);
  if (!match) return null;
  const date = match[1];
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(4, 6));
  const day = Number(date.slice(6, 8));
  if (!match[2] || params.VALUE === "DATE") {
    const start = zonedToUtc(year, month, day, 0, 0, 0, fallbackZone);
    return { ms: start, allDay: true };
  }
  const hour = Number(match[2].slice(0, 2));
  const minute = Number(match[2].slice(2, 4));
  const second = Number(match[2].slice(4, 6));
  if (match[3] === "Z") return { ms: Date.UTC(year, month - 1, day, hour, minute, second), allDay: false };
  const zone = params.TZID || fallbackZone;
  return { ms: zonedToUtc(year, month, day, hour, minute, second, zone), allDay: false };
}

function addMonths(ms, months, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(ms))
      .map((part) => [part.type, part.value]),
  );
  const index = Number(parts.year) * 12 + (Number(parts.month) - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const day = Math.min(Number(parts.day), new Date(Date.UTC(year, month, 0)).getUTCDate());
  return zonedToUtc(
    year,
    month,
    day,
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
    timeZone,
  );
}

function weekday(ms, timeZone) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(new Date(ms));
  return { Sun: "SU", Mon: "MO", Tue: "TU", Wed: "WE", Thu: "TH", Fri: "FR", Sat: "SA" }[name];
}

function ruleOf(value) {
  const rule = {};
  for (const part of value.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0) rule[part.slice(0, eq).toUpperCase()] = part.slice(eq + 1);
  }
  return rule;
}

function occurrences(start, duration, rule, windowStart, windowEnd, zone) {
  if (!rule) return start + duration > windowStart && start < windowEnd ? [start] : [];
  const interval = Math.min(30, Math.max(1, Number(rule.INTERVAL || 1) || 1));
  const count = rule.COUNT ? Math.min(Number(rule.COUNT) || 1, 200) : 200;
  const until = rule.UNTIL ? parseStamp(rule.UNTIL, {}, zone)?.ms : windowEnd;
  const limit = Math.min(windowEnd, until ?? windowEnd);
  const days = rule.BYDAY?.split(",").map((day) => day.replace(/^[-+0-9]+/, "")) ?? null;
  const hits = [];
  const freq = rule.FREQ;
  if (freq === "MONTHLY" || freq === "YEARLY") {
    const step = freq === "YEARLY" ? 12 * interval : interval;
    let cursor = start;
    if (cursor + duration < windowStart) {
      const ahead = new Date(windowStart);
      const origin = new Date(start);
      const months =
        (ahead.getUTCFullYear() - origin.getUTCFullYear()) * 12 +
        (ahead.getUTCMonth() - origin.getUTCMonth()) -
        step;
      if (months > 0) cursor = addMonths(start, Math.floor(months / step) * step, zone);
    }
    let guard = 0;
    while (cursor < limit && hits.length < count && guard < 80) {
      if (cursor + duration > windowStart) hits.push(cursor);
      const next = addMonths(cursor, step, zone);
      if (next <= cursor) break;
      cursor = next;
      guard += 1;
    }
    return hits;
  }
  const day = 24 * 60 * 60 * 1000;
  const stepDays = freq === "WEEKLY" && !days ? 7 * interval : days ? 1 : interval;
  let cursor = start;
  if (cursor < windowStart) {
    const steps = Math.floor((windowStart - cursor) / (stepDays * day));
    cursor += steps * stepDays * day;
  }
  let guard = 0;
  while (cursor < limit && hits.length < count && guard < 120) {
    const weeks = Math.floor((cursor - start) / (7 * day));
    const weekOk = freq !== "WEEKLY" || weeks % interval === 0;
    const dayOk = !days || days.includes(weekday(cursor, zone));
    if (weekOk && dayOk && cursor + duration > windowStart) hits.push(cursor);
    cursor += stepDays * day;
    guard += 1;
  }
  return hits;
}

export function calendarTitle(text) {
  const head = unfold(text).split("BEGIN:VEVENT")[0];
  let name = "";
  for (const line of head.split("\n")) {
    const item = property(line);
    if (!item) continue;
    if (item.name === "X-WR-CALNAME") name = unescapeText(item.value);
    else if (item.name === "NAME" && !name) name = unescapeText(item.value);
  }
  return name || null;
}

function accountFromUrl(url) {
  const match = url.pathname.match(/\/ical\/([^/]+)\//i);
  if (!match) return null;
  let id;
  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  if (!/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(id)) return null;
  if (
    id.endsWith("@group.calendar.google.com") ||
    id.endsWith("@import.calendar.google.com")
  ) {
    return null;
  }
  return id.slice(0, 120);
}

export function parseCalendar(text, now = new Date()) {
  const unfolded = unfold(text);
  if (!unfolded.includes("BEGIN:VCALENDAR")) throw invalid();
  const windowStart = now.getTime() - 12 * 60 * 60 * 1000;
  const windowEnd = now.getTime() + WINDOW_MS;
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const events = [];
  for (const block of blocks) {
    const body = block.split("END:VEVENT")[0];
    const lines = body.split("\n").filter(Boolean);
    let start = null;
    let end = null;
    let summary = "";
    let rule = null;
    let cancelled = false;
    let transparent = false;
    let privateEvent = false;
    const excluded = new Set();
    for (const line of lines) {
      const item = property(line);
      if (!item) continue;
      if (item.name === "DTSTART") start = parseStamp(item.value, item.params, ZONE);
      if (item.name === "DTEND") end = parseStamp(item.value, item.params, ZONE);
      if (item.name === "SUMMARY") summary = unescapeText(item.value);
      if (item.name === "RRULE") rule = ruleOf(item.value);
      if (item.name === "STATUS" && item.value.toUpperCase() === "CANCELLED") cancelled = true;
      if (item.name === "TRANSP" && item.value.toUpperCase() === "TRANSPARENT") transparent = true;
      if (item.name === "CLASS" && item.value.toUpperCase() === "PRIVATE") privateEvent = true;
      if (item.name === "EXDATE") {
        for (const piece of item.value.split(",")) {
          const stamp = parseStamp(piece, item.params, ZONE);
          if (stamp) excluded.add(stamp.ms);
        }
      }
    }
    if (!start || cancelled) continue;
    const duration = end ? Math.max(end.ms - start.ms, 60 * 1000) : start.allDay ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
    for (const ms of occurrences(start.ms, duration, rule, windowStart, windowEnd, ZONE)) {
      if (excluded.has(ms)) continue;
      events.push({
        start: new Date(ms).toISOString(),
        end: new Date(ms + duration).toISOString(),
        summary: privateEvent ? "Ocupado" : summary || "Ocupado",
        allDay: start.allDay,
        busy: !transparent,
      });
    }
  }
  events.sort((left, right) => left.start.localeCompare(right.start));
  return events.slice(0, MAX_EVENTS);
}

async function readBody(response) {
  const reader = response.body?.getReader();
  if (!reader) throw invalid();
  const chunks = [];
  let size = 0;
  while (true) {
    const step = await reader.read();
    if (step.done) break;
    size += step.value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw invalid();
    }
    chunks.push(Buffer.from(step.value));
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function loadCalendarLink(input, options = {}) {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const lookup = options.lookup ?? dnsLookup;
  const now = options.now ?? new Date();
  const requested = normalizeCalendarUrl(input);
  let current = requested;
  for (let hop = 0; hop < 3; hop += 1) {
    await assertPublic(current, lookup);
    let response;
    try {
      response = await fetchImpl(current.href, {
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        headers: {
          accept: "text/calendar, text/plain;q=0.8",
          "user-agent": "AgendarUnaCita/calendar-feed",
        },
      });
    } catch {
      throw invalid("calendar_unreachable");
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw invalid();
      current = normalizeCalendarUrl(new URL(location, current).href);
      continue;
    }
    if (!response.ok) {
      throw invalid(
        response.status === 404 && current.hostname === "calendar.google.com"
          ? "calendar_not_public"
          : "calendar_unreachable",
      );
    }
    const text = await readBody(response);
    return {
      host: current.hostname,
      requestedUrl: requested.href,
      checkedAt: now.toISOString(),
      name: calendarTitle(text),
      account: accountFromUrl(requested),
      events: parseCalendar(text, now),
    };
  }
  throw invalid();
}
