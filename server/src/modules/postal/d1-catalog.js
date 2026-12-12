export function createD1PostalCatalog(db) {
  return {
    async lookup(code) {
      const row = await db.prepare("SELECT document FROM postal_codes WHERE code = ?").bind(code).first();
      if (!row?.document) return null;
      const place = JSON.parse(row.document);
      const state = place.s;
      const municipality = place.m;
      const city = place.c && place.c !== municipality && place.c !== state ? place.c : "";
      return {
        postalCode: code,
        state,
        municipality,
        city,
        neighborhoods: place.n,
      };
    },
  };
}
