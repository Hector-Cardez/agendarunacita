import { cp, rm } from "node:fs/promises";
import path from "node:path";

const source = path.resolve("client/dist");
const target = path.resolve("public");

await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true });
