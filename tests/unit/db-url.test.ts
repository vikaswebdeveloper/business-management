import { describe, expect, it } from "vitest";
import { dbUrl } from "@/lib/db-url";

describe("dbUrl", () => {
  it("asks for the strict ssl mode", () => {
    for (const m of ["require", "prefer", "verify-ca"]) {
      expect(dbUrl(`postgresql://u:p@h/db?sslmode=${m}`)).toBe("postgresql://u:p@h/db?sslmode=verify-full");
    }
    expect(dbUrl("postgresql://u:p@h/db?sslmode=require&channel_binding=require")).toBe("postgresql://u:p@h/db?sslmode=verify-full&channel_binding=require");
  });
  it("leaves other urls alone", () => {
    expect(dbUrl("postgresql://u:p@h/db?sslmode=verify-full")).toBe("postgresql://u:p@h/db?sslmode=verify-full");
    expect(dbUrl("postgresql://postgres@localhost:5440/bm")).toBe("postgresql://postgres@localhost:5440/bm");
    expect(dbUrl(undefined)).toBeUndefined();
  });
});
