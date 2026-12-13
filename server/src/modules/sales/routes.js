import { createHash, timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { httpError } from "../../http/errors.js";

const accessSchema = z
  .object({
    maxGoogleAccounts: z.number().int().min(1).max(4),
  })
  .strict();

function tokenMatches(expected, presented) {
  const left = createHash("sha256").update(String(expected)).digest();
  const right = createHash("sha256").update(String(presented)).digest();
  return timingSafeEqual(left, right);
}

function presentedToken(req) {
  const header = String(req.headers.authorization ?? "");
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
}

export function mountSales(app, { organizations, salesToken = "", adminToken = "" }) {
  const router = Router();
  const doorOpen = Boolean(salesToken) && (!adminToken || !tokenMatches(salesToken, adminToken));

  router.use((req, res, next) => {
    res.set("cache-control", "no-store");
    if (!doorOpen) {
      next(httpError(404, "sales_unconfigured", "Not Found"));
      return;
    }
    if (!tokenMatches(salesToken, presentedToken(req))) {
      setTimeout(() => {
        next(httpError(401, "sales_required", "Sign in to open this door."));
      }, 800);
      return;
    }
    next();
  });

  router.get("/clients", async (_req, res) => {
    res.json({ clients: await organizations().listForSales() });
  });

  router.patch("/clients/:slug", async (req, res) => {
    const parsed = accessSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw httpError(400, "invalid_body", "The request fields are not valid.");
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(req.params.slug)) {
      throw httpError(404, "not_found", "Not Found");
    }
    const organization = await organizations().setMaxGoogleAccounts(
      req.params.slug,
      parsed.data.maxGoogleAccounts,
    );
    res.json({
      slug: organization.slug,
      name: organization.name,
      maxGoogleAccounts: organization.maxGoogleAccounts,
      accounts: (organization.googleAccounts ?? []).map((item) => ({
        id: item.id,
        account: item.account ?? "",
      })),
    });
  });

  app.use("/api/v1/sales", router);
}
