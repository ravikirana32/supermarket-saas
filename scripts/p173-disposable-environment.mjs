import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const composeFile = resolve(root, "docker-compose.p173.yml");
const project = "supermarket-p173-disposable";
const action = process.argv[2] || "start";
const enabled = process.env.P173_DISPOSABLE_ENV === "1";
const password = process.env.P173_POSTGRES_PASSWORD || "";

function run(args) {
  const result = spawnSync("docker", args, {
    cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    env: process.env, timeout: 180000, maxBuffer: 2 * 1024 * 1024
  });
  if (result.error) throw new Error(`Docker command unavailable: ${result.error.message}`);
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || `docker exited ${result.status}`).trim());
  return result.stdout.trim();
}
if (!enabled) {
  console.log("SKIP: set P173_DISPOSABLE_ENV=1 to manage the isolated P173 test stack.");
  process.exit(0);
}
if (!["start", "status", "stop"].includes(action)) throw new Error("Action must be start, status or stop.");
if (action === "start" && password.length < 24) throw new Error("P173_POSTGRES_PASSWORD must contain at least 24 characters.");
const base = ["compose", "-p", project, "-f", composeFile];
if (action === "start") {
  run([...base, "up", "-d", "--wait"]);
  console.log("PASS isolated P173 PostgreSQL and Redis are healthy.");
  console.log("PostgreSQL: 127.0.0.1:55432 / database supermarket_p173_test");
  console.log("Redis: 127.0.0.1:56379");
  console.log("This compose project uses a dedicated named volume and does not mount the normal application database volume.");
} else if (action === "status") {
  console.log(run([...base, "ps"]));
} else {
  run([...base, "stop"]);
  console.log("PASS P173 services stopped; disposable volume retained for restart.");
}
