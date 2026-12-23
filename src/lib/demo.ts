// The public demo account. Its login is shown on the login page so anyone can try the app, so it is protected:
// nobody can change its password, lock it with wrong passwords, pay with it or switch its business off.
export const DEMO_LOGIN = {
  email: (process.env.NEXT_PUBLIC_DEMO_EMAIL || "demo@gmail.com").toLowerCase(),
  password: process.env.NEXT_PUBLIC_DEMO_PASSWORD || "123456123456",
} as const;

/** True for the shared demo login (its username is its email address). */
export function isDemoLogin(username: string | null | undefined): boolean {
  return !!username && username.trim().toLowerCase() === DEMO_LOGIN.email;
}

export const DEMO_BLOCKED = "This is the shared demo account, so this is switched off. Create your own account to use it.";
