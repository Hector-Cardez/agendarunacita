import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import { createApp } from "../server/src/app.js";
import { loadConfig } from "../server/src/config/env.js";
import { createD1OrganizationStore } from "../server/src/modules/organizations/d1-store.js";
import { createD1PostalCatalog } from "../server/src/modules/postal/d1-catalog.js";

const config = loadConfig({
  NODE_ENV: "production",
  HOST: "0.0.0.0",
  PORT: "3000",
  ADMIN_TOKEN: env.ADMIN_TOKEN ?? "",
  SALES_TOKEN: env.SALES_TOKEN ?? "",
  REQUIRE_ADMIN: env.REQUIRE_ADMIN ?? "1",
  GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID ?? "",
  GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET ?? "",
  GOOGLE_REDIRECT_URI: env.GOOGLE_REDIRECT_URI ?? "",
  PUBLIC_ORIGIN: env.PUBLIC_ORIGIN ?? "",
});
config.database = "d1";

const app = createApp({
  config,
  store: createD1OrganizationStore(env.DB),
  postalCatalog: createD1PostalCatalog(env.DB),
});

app.listen(3000);

export default httpServerHandler({ port: 3000 });
