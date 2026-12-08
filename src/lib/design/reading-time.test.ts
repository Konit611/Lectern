import { describe, expect, it } from "vitest";
import { formatMinutes, readingMinutes } from "./reading-time";

describe("reading time", () => {
  it("estimates by language", () => {
    expect(readingMinutes(0, "en")).toBe(0);
    expect(readingMinutes(10, "en")).toBe(1);
    expect(readingMinutes(1311 * 60, "en")).toBe(60);
    expect(readingMinutes(6600, "ja")).toBe(13);
    expect(readingMinutes(6000, "ko")).toBe(10);
    expect(readingMinutes(1311, "fr")).toBe(1);
  });

  it("formats minutes", () => {
    expect(formatMinutes(40)).toBe("40분");
    expect(formatMinutes(60)).toBe("1시간");
    expect(formatMinutes(75)).toBe("1시간 15분");
  });
});
