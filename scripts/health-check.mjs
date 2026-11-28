
const checks = [
  ["PostgreSQL", process.env.DATABASE_URL || "postgresql://supermarket_app:local_dev_only_change_me@localhost:5432/supermarket"],
  ["Redis", process.env.REDIS_URL || "redis://localhost:6379"]
];
let failed = false;
for (const [name, url] of checks) {
  try {
    const u = new URL(url);
    const net = await import("node:net");
    await new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: u.hostname, port: Number(u.port) }, () => {
        socket.end(); resolve();
      });
      socket.setTimeout(2500, () => { socket.destroy(); reject(new Error("timeout")); });
      socket.on("error", reject);
    });
    console.log(`PASS ${name}: TCP endpoint reachable`);
  } catch (error) {
    failed = true;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}
if (failed) process.exitCode = 1;
