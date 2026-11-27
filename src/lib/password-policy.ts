const COMMON = new Set([
  "password", "password1", "password123", "qwerty123", "123456789", "1234567890", "admin12345",
  "welcome123", "letmein123", "iloveyou1", "abc12345", "password@123", "admin@12345", "owner@1234x",
]);

/** Returns an error message, or null when the password is acceptable. */
export function passwordProblem(password: string, username?: string): string | null {
  if (password.length < 10) return "Password must be at least 10 characters";
  if (password.length > 128) return "Password is too long (max 128 characters)";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password must contain letters and numbers";
  if (COMMON.has(password.toLowerCase())) return "This password is too common";
  if (username && password.toLowerCase().includes(username.toLowerCase()) && username.length >= 3)
    return "Password must not contain the username";
  return null;
}
