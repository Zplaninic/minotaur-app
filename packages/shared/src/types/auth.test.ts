import { describe, expect, it } from "vitest";
import { signupBody } from "./auth.js";

const valid = {
  joinCode: " abcd2345 ",
  name: "Ana",
  surname: "Horvat",
  email: "Ana@Example.com",
  password: "a long enough password",
};

describe("signupBody", () => {
  it("accepts a climber's details, with the code in capitals and the email lowercase", () => {
    expect(signupBody.parse(valid)).toEqual({
      ...valid,
      joinCode: "ABCD2345",
      email: "ana@example.com",
      transport: "cookie",
    });
  });

  it.each([
    ["no join code", { ...valid, joinCode: " " }],
    ["no name", { ...valid, name: "" }],
    ["an invalid email", { ...valid, email: "not-an-email" }],
    ["a short password", { ...valid, password: "short" }],
  ])("rejects %s", (_case, body) => {
    expect(signupBody.safeParse(body).success).toBe(false);
  });
});
