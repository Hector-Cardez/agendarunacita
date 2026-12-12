import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function createPostalCatalog(dataDir, rows) {
  let table = rows ?? null;

  function read() {
    if (table) return table;
    const file = dataDir ? path.join(dataDir, "postal-codes.json") : "";
    table = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
    return table;
  }

  return {
    lookup(code) {
      const row = read()[code];
      if (!row) return null;
      const state = row.s;
      const municipality = row.m;
      const city = row.c && row.c !== municipality && row.c !== state ? row.c : "";
      return {
        postalCode: code,
        state,
        municipality,
        city,
        neighborhoods: row.n,
      };
    },
  };
}
