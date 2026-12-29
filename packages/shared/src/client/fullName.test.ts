import { describe, expect, it } from "vitest";
import { splitFullName } from "./fullName.js";

describe("splitFullName", () => {
  it("splits a name and surname", () => {
    expect(splitFullName("Marina Lapadatović")).toEqual({ name: "Marina", surname: "Lapadatović" });
  });

  it("keeps everything after the first space as the surname", () => {
    expect(splitFullName("Ana Horvat Novak")).toEqual({ name: "Ana", surname: "Horvat Novak" });
  });

  it("ignores extra whitespace, tabs and line breaks", () => {
    expect(splitFullName("  Marina\t Lapadatović\n")).toEqual({ name: "Marina", surname: "Lapadatović" });
  });

  it("does not split a single word or blank text", () => {
    expect(splitFullName(" Marina ")).toBeUndefined();
    expect(splitFullName("  ")).toBeUndefined();
  });
});
