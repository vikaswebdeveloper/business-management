import { execFileSync } from "node:child_process";

export default function globalTeardown() {
  try {
    execFileSync(process.execPath, ["scripts/free-port.mjs", "3200"], { stdio: "ignore" });
  } catch {}
}
