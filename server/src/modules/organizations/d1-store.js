import { httpError } from "../../http/errors.js";
import { createOrganizationStore } from "./store.js";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXT = /^(jpg|png|webp)$/;

function imageKey(slug, id, ext) {
  if (!SLUG.test(slug) || slug.length > 60 || !IMAGE_ID.test(id) || !EXT.test(ext)) {
    throw httpError(404, "not_found", "Not Found");
  }
  return `${slug}/${id}.${ext}`;
}

export function createD1OrganizationStore(db) {
  return createOrganizationStore(null, {
    async readAll() {
      const { results } = await db.prepare("SELECT document FROM organizations").all();
      return (results ?? []).map((row) => JSON.parse(row.document));
    },
    async writeAll(rows) {
      const statements = [db.prepare("DELETE FROM organizations")];
      for (const row of rows) {
        statements.push(
          db.prepare("INSERT INTO organizations (slug, document) VALUES (?, ?)").bind(
            row.slug,
            JSON.stringify(row),
          ),
        );
      }
      await db.batch(statements);
    },
    async saveImage(slug, id, ext, buffer, contentType) {
      const key = imageKey(slug, id, ext);
      await db
        .prepare(
          "INSERT INTO images (key, content_type, bytes) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET content_type = excluded.content_type, bytes = excluded.bytes",
        )
        .bind(key, contentType, buffer)
        .run();
    },
    async deleteImage(slug, id, ext) {
      await db.prepare("DELETE FROM images WHERE key = ?").bind(imageKey(slug, id, ext)).run();
    },
    async loadImage(slug, id, ext) {
      const row = await db
        .prepare("SELECT bytes FROM images WHERE key = ?")
        .bind(imageKey(slug, id, ext))
        .first();
      if (!row?.bytes) return null;
      return row.bytes;
    },
  });
}
