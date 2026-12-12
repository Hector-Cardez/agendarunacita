const ZONE = "America/Mexico_City";
const FIRST_HOUR = 7;
const LAST_HOUR = 21;

function zonedToUtc(year, month, day, hour) {
  let utc = Date.UTC(year, month - 1, day, hour, 0, 0);
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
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
    const wanted = Date.UTC(year, month - 1, day, hour, 0, 0);
    const delta = wanted - shown;
    if (delta === 0) break;
    utc += delta;
  }
  return new Date(utc);
}

export function overlaps(start, end, intervals) {
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return true;
  return intervals.some((interval) => {
    const busyFrom = Date.parse(interval.start);
    const busyTo = Date.parse(interval.end);
    return from < busyTo && to > busyFrom;
  });
}

function connectedFeeds(organization) {
  if (Array.isArray(organization.calendarFeeds)) return organization.calendarFeeds;
  return organization.calendarFeed?.url ? [organization.calendarFeed] : [];
}

export function busyIntervals(organization, clinicId = null) {
  const clinics = organization.clinics ?? [];
  const scoped = Boolean(clinicId) && clinics.some((clinic) => clinic.id === clinicId);
  const google = scoped
    ? []
    : connectedFeeds(organization).flatMap((feed) =>
        (feed.events ?? [])
          .filter((event) => event.busy !== false)
          .map((event) => ({ start: event.start, end: event.end })),
      );
  const booked = (organization.bookings ?? [])
    .filter((booking) => !scoped || !booking.clinicId || booking.clinicId === clinicId)
    .map((booking) => ({ start: booking.start, end: booking.end }));
  return [...google, ...booked];
}

export function dayWindow(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) return null;
  const start = new Date(`${date}T00:00:00-06:00`);
  if (Number.isNaN(start.getTime())) return null;
  return {
    start: start.toISOString(),
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };
}

export function slotsForDate(date, now = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = zonedToUtc(year, month, day, 12);
  const shown = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(probe);
  if (shown !== date) return null;

  const slots = [];
  for (let hour = FIRST_HOUR; hour < LAST_HOUR; hour += 1) {
    const start = zonedToUtc(year, month, day, hour);
    const end = zonedToUtc(year, month, day, hour + 1);
    if (end.getTime() <= now.getTime()) continue;
    slots.push({ start: start.toISOString(), end: end.toISOString() });
  }
  return slots;
}

export function describeSlots(date, organization, now = new Date(), clinicId = null, extraBusy = []) {
  const slots = slotsForDate(date, now);
  if (!slots) return null;
  const busy = [...busyIntervals(organization, clinicId), ...extraBusy];
  return slots.map((slot) => ({
    start: slot.start,
    end: slot.end,
    state: overlaps(slot.start, slot.end, busy) ? "busy" : "free",
  }));
}
