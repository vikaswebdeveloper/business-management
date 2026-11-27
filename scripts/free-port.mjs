// Stops whatever is listening on a port (used for the e2e test server, which can outlive a test run on Windows).
// usage: node scripts/free-port.mjs 3200
import { execSync } from "node:child_process";

const port = String(process.argv[2] ?? "3200");
const pids = new Set();

try {
  if (process.platform === "win32") {
    const out = execSync("netstat -ano -p tcp", { encoding: "utf8" });
    for (const line of out.split(/\r?\n/)) {
      if (!line.includes("LISTENING")) continue;
      const cols = line.trim().split(/\s+/);
      if (cols[1]?.endsWith(`:${port}`)) pids.add(cols[4]);
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" });
      } catch {}
    }
  } else {
    const out = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN || true`, { encoding: "utf8" });
    for (const pid of out.split(/\s+/).filter(Boolean)) {
      try {
        process.kill(Number(pid), "SIGTERM");
      } catch {}
    }
  }
} catch {}
