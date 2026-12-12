import Busboy from "busboy";
import { z } from "zod";
import { httpError } from "../../http/errors.js";

export const createSchema = z
  .object({
    name: z.string().trim().min(2).max(99),
    slug: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

export const patchSchema = z
  .object({
    name: z.string().trim().min(2).max(99).optional(),
    summary: z.string().trim().max(150).optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    whatsapp: z.string().max(20).nullable().optional(),
    emailConfirmation: z.boolean().optional(),
    emailReminder: z.boolean().optional(),
    reminderHoursBefore: z.number().int().min(1).max(72).optional(),
  })
  .strict();

export const calendarSchema = z
  .object({
    provider: z.enum(["google", "microsoft"]),
  })
  .strict();

export const calendarFeedSchema = z
  .object({
    url: z.string().trim().min(12).max(2000),
  })
  .strict();

export const googleCalendarsSchema = z
  .object({
    ids: z.array(z.string().trim().min(3).max(300)).max(3),
  })
  .strict();

export const bookingSchema = z
  .object({
    start: z.string().datetime(),
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().min(10).max(20),
    clinicId: z.string().uuid().optional(),
  })
  .strict();

export const clinicsSchema = z
  .object({
    clinics: z
      .array(
        z
          .object({
            id: z.string().uuid().optional(),
            name: z.string().trim().max(40).optional().default(""),
            postalCode: z.string().regex(/^\d{5}$/),
            neighborhood: z.string().trim().min(1).max(100),
            calendarId: z.string().trim().min(3).max(300).nullable().optional(),
          })
          .strict(),
      )
      .max(4),
  })
  .strict();

export function normalizePhone(input) {
  let digits = String(input).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("52")) digits = digits.slice(2);
  if (digits.length === 13 && digits.startsWith("521")) digits = digits.slice(3);
  if (!/^\d{10}$/.test(digits)) {
    throw httpError(422, "invalid_phone", "Enter a 10-digit phone number.");
  }
  return digits;
}

export function normalizeWhatsapp(input) {
  if (input == null || String(input).trim() === "") return null;
  let digits = String(input).replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("521")) digits = `52${digits.slice(3)}`;
  if (digits.length === 10) digits = `52${digits}`;
  if (!/^52\d{10}$/.test(digits)) {
    throw httpError(422, "invalid_whatsapp", "Enter a 10-digit Mexican mobile number.");
  }
  return digits;
}

export function readImageUpload(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers["content-type"] ?? "";
    if (!contentType.includes("multipart/form-data")) {
      reject(httpError(400, "invalid_upload", "Upload must be a file."));
      return;
    }

    const busboy = Busboy({
      headers: req.headers,
      limits: {
        files: 1,
        fileSize: 2 * 1024 * 1024,
        fields: 3,
        fieldSize: 160,
        parts: 4,
      },
    });
    const chunks = [];
    let tooBig = false;
    let sawFile = false;
    let alt = "";

    busboy.on("field", (name, value) => {
      if (name === "alt") alt = String(value);
    });
    busboy.on("file", (_name, file) => {
      if (sawFile) {
        file.resume();
        return;
      }
      sawFile = true;
      file.on("data", (chunk) => chunks.push(chunk));
      file.on("limit", () => {
        tooBig = true;
      });
    });
    busboy.on("error", () => {
      reject(httpError(400, "invalid_upload", "Upload could not be read."));
    });
    busboy.on("finish", () => {
      if (tooBig) {
        reject(httpError(413, "file_too_large", "Image must be 2 MB or smaller."));
        return;
      }
      if (!sawFile) {
        reject(httpError(400, "invalid_upload", "Choose an image file."));
        return;
      }
      resolve({
        buffer: Buffer.concat(chunks),
        alt: alt.replace(/[\u0000-\u001F]/g, "").trim().slice(0, 120),
      });
    });
    req.pipe(busboy);
  });
}
