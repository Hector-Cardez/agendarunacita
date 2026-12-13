import path from "node:path";
import express from "express";
import helmet from "helmet";
import { healthLivePath, healthReadyPath } from "@agendarunacita/contracts";
import { errorHandler, httpError, notFound } from "./http/errors.js";
import { createGoogleCalendar } from "./modules/organizations/google.js";
import { mountOrganizations } from "./modules/organizations/routes.js";
import { mountSales } from "./modules/sales/routes.js";
import { createOrganizationStore } from "./modules/organizations/store.js";
import { createPostalCatalog } from "./modules/postal/catalog.js";

function mountClient(app, clientDist) {
  app.use(express.static(clientDist, { index: false, redirect: false }));
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path === "/api" || req.path.startsWith("/api/")) return next();
    res.sendFile(path.join(clientDist, "index.html"), (error) => {
      if (error) next();
    });
  });
}

export function createApp({ config, logger, store, google, postalCatalog, clientDist }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.setHeader("X-Request-Id", req.id);
    next();
  });

  app.get(healthLivePath, (_req, res) => {
    res.json({ status: "live" });
  });

  // No database pool exists yet, so this cannot claim PostgreSQL is reachable.
  app.get(healthReadyPath, (_req, res) => {
    if (config.database === "d1") {
      res.json({ status: "ready", database: "d1" });
      return;
    }
    if (!config.databaseUrl) {
      res.json({ status: "ready", database: "not_configured" });
      return;
    }

    logger?.warn("database_url_set_without_pool");
    res.status(503).type("application/problem+json").json({
      type: "about:blank",
      title: "Service Unavailable",
      status: 503,
      code: "database_unchecked",
      detail: "A database URL is set, and this process cannot check it yet.",
    });
  });

  let activeStore = store ?? null;
  function organizations() {
    if (!activeStore) {
      if (!config.dataDir) {
        throw httpError(500, "storage_unconfigured", "Storage directory is not configured.");
      }
      activeStore = createOrganizationStore(config.dataDir);
    }
    return activeStore;
  }
  const postal = postalCatalog ?? createPostalCatalog(config.dataDir);
  app.get("/api/v1/postal-codes/:code", async (req, res) => {
    if (!/^\d{5}$/.test(req.params.code)) {
      throw httpError(400, "invalid_body", "The request fields are not valid.");
    }
    const place = await Promise.resolve(postal.lookup(req.params.code));
    if (!place) {
      throw httpError(404, "unknown_postal_code", "That postal code is not in the Mexican catalog.");
    }
    res.json(place);
  });

  mountOrganizations(app, {
    organizations,
    google: google ?? createGoogleCalendar(config),
    postal,
    publicOrigin: config.publicOrigin || "http://127.0.0.1:5173",
    adminToken: config.adminToken ?? "",
    requireAdmin: config.requireAdmin === true,
  });

  mountSales(app, {
    organizations,
    salesToken: config.salesToken ?? "",
    adminToken: config.adminToken ?? "",
  });

  if (clientDist) mountClient(app, clientDist);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
