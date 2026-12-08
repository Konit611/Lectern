import { describe, expect, it } from "vitest";
import { authCookieValue, checkAuthCookie, checkBasicAuth, safeNextPath } from "./basic-auth";

const header = (user: string, pass: string) => `Basic ${btoa(`${user}:${pass}`)}`;

describe("checkBasicAuth", () => {
  it("is misconfigured when env values are empty", () => {
    expect(checkBasicAuth(header("a", "b"), undefined, "b")).toBe("misconfigured");
    expect(checkBasicAuth(header("a", "b"), "a", "")).toBe("misconfigured");
  });

  it("rejects missing or malformed headers", () => {
    expect(checkBasicAuth(null, "a", "b")).toBe("unauthorized");
    expect(checkBasicAuth("Bearer xyz", "a", "b")).toBe("unauthorized");
    expect(checkBasicAuth("Basic !!!notbase64", "a", "b")).toBe("unauthorized");
    expect(checkBasicAuth(`Basic ${btoa("nocolon")}`, "a", "b")).toBe("unauthorized");
  });

  it("rejects wrong credentials", () => {
    expect(checkBasicAuth(header("a", "wrong"), "a", "b")).toBe("unauthorized");
    expect(checkBasicAuth(header("x", "b"), "a", "b")).toBe("unauthorized");
  });

  it("accepts correct credentials, including colons in the password", () => {
    expect(checkBasicAuth(header("me", "pa:ss"), "me", "pa:ss")).toBe("ok");
  });
});

describe("auth cookie", () => {
  it("is stable for the same credentials and changes with the password", async () => {
    const a = await authCookieValue("me", "pw1");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await authCookieValue("me", "pw1")).toBe(a);
    expect(await authCookieValue("me", "pw2")).not.toBe(a);
    expect(await authCookieValue("you", "pw1")).not.toBe(a);
  });

  it("checks a cookie against the configured credentials", async () => {
    const v = await authCookieValue("me", "pw");
    expect(await checkAuthCookie(v, "me", "pw")).toBe(true);
    expect(await checkAuthCookie(v, "me", "other")).toBe(false);
    expect(await checkAuthCookie(undefined, "me", "pw")).toBe(false);
    expect(await checkAuthCookie(v, undefined, "pw")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("allows same-site paths only", () => {
    expect(safeNextPath("/books/1/read?ch=2")).toBe("/books/1/read?ch=2");
    for (const bad of ["//evil.com", "https://evil.com", "evil", "", null, undefined, "/\\evil.com"]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});
