import { describe, expect, it } from "vitest";
import { signupLink } from "./org.js";

describe("signupLink", () => {
  it("points at the signup page with the join code", () => {
    expect(signupLink("https://app.example.com", "ABCD2345")).toBe("https://app.example.com/signup?code=ABCD2345");
  });
});
