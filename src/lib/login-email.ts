// Every login is an email address. It is stored in both `email` and `username`, so the login form needs only one field.
export const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

export function normaliseEmail(v: FormDataEntryValue | null | undefined): string {
  return String(v ?? "").trim().toLowerCase().slice(0, 120);
}

/** The part before the @, used so a password cannot simply repeat the email. */
export const emailName = (email: string) => email.split("@")[0];

type UserLookup = { user: { findFirst: (args: { where: { OR: ({ username: string } | { email: string })[] } }) => Promise<unknown> } };

/** True when any login (business login, administrator or platform owner) already uses this address. */
export async function emailTaken(tx: UserLookup, email: string): Promise<boolean> {
  return !!(await tx.user.findFirst({ where: { OR: [{ username: email }, { email }] } }));
}
