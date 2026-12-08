import { describe, expect, it } from "vitest";
import { checkBasicAuth } from "./basic-auth";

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
