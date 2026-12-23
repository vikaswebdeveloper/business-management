import { Pool } from "pg";

// shared by every test file in the worker: never ended by hand, it lets the worker exit once idle
export const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, idleTimeoutMillis: 1000, allowExitOnIdle: true });

/** The newest email sent to an address, read from the test outbox. */
export async function lastMail(to: string, subject: RegExp): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const { rows } = await pool.query('SELECT subject, body FROM "EmailOutbox" WHERE "toAddress" = $1 ORDER BY id DESC', [to]);
    const hit = rows.find((r) => subject.test(r.subject));
    if (hit) return hit.body as string;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`No email "${subject}" for ${to}`);
}
export const linkIn = (body: string) => body.match(/https?:\/\/\S+/)![0];

