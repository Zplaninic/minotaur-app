import { describe, expect, it } from "vitest";
import { needsInstallHint } from "./installHintDevice";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";

describe("needsInstallHint", () => {
  it("asks iPhones in the browser to add the app", () => {
    expect(needsInstallHint({ userAgent: IPHONE, maxTouchPoints: 5, standalone: false })).toBe(true);
  });

  it("recognises an iPad, which reports itself as a Mac with a touch screen", () => {
    expect(needsInstallHint({ userAgent: MAC, maxTouchPoints: 5, standalone: false })).toBe(true);
  });

  it("stays away once the app is opened from the home screen", () => {
    expect(needsInstallHint({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true })).toBe(false);
  });

  it("leaves Macs and Android, which have their own install prompt, alone", () => {
    expect(needsInstallHint({ userAgent: MAC, maxTouchPoints: 0, standalone: false })).toBe(false);
    expect(needsInstallHint({ userAgent: ANDROID, maxTouchPoints: 5, standalone: false })).toBe(false);
  });
});
