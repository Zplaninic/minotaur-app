import { describe, expect, it } from "vitest";
import { fakeJpeg } from "../../test/jpeg.js";
import { jpegSize } from "./jpeg.js";

describe("jpegSize", () => {
  it("reads the size from the frame header", () => {
    expect(jpegSize(fakeJpeg(1200, 1600))).toEqual({ width: 1200, height: 1600 });
  });

  it("rejects bytes that are not a JPEG", () => {
    expect(jpegSize(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });

  it("rejects a JPEG cut off before its frame header", () => {
    expect(jpegSize(fakeJpeg(1200, 1600).subarray(0, 20))).toBeNull();
  });
});
