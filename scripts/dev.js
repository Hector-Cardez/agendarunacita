import { spawn } from "node:child_process";

const workspaces = ["@agendarunacita/server", "@agendarunacita/client"];

const children = workspaces.map((name) =>
  spawn("npm", ["run", "dev", "-w", name], {
    stdio: "inherit",
    env: process.env,
  }),
);

function stop() {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
}

for (const child of children) {
  child.on("exit", (code, signal) => {
    if (signal === "SIGTERM") return;
    stop();
    process.exit(code ?? 1);
  });
}

process.on("SIGINT", () => {
  stop();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stop();
  process.exit(0);
});
