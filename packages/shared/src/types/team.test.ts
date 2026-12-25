import { describe, expect, it } from "vitest";
import { addTeamMemberBody, setUserPasswordBody, updateTeamMemberBody } from "./team.js";

const password = "a long enough password";

describe("addTeamMemberBody", () => {
  it("accepts an existing member", () => {
    const body = { kind: "existing", memberId: "7", role: "trainer", password };
    expect(addTeamMemberBody.parse(body)).toEqual(body);
  });

  it("accepts a new person and stores the email lowercase", () => {
    const body = { kind: "new", name: " Ana ", surname: "Horvat", email: "Ana@Example.com", role: "admin", password };
    expect(addTeamMemberBody.parse(body)).toMatchObject({ name: "Ana", email: "ana@example.com", role: "admin" });
  });

  it("accepts a climber, who keeps their password", () => {
    const body = { kind: "climber", userId: "9", role: "trainer" };
    expect(addTeamMemberBody.parse(body)).toEqual(body);
  });

  it.each([
    ["a role that is not on the team", { role: "climber" }],
    ["a short password", { password: "short" }],
    ["an invalid email", { email: "ana@" }],
    ["no surname", { surname: "" }],
  ])("rejects %s", (_label, override) => {
    const body = { kind: "new", name: "Ana", surname: "Horvat", email: "ana@example.com", role: "trainer", password };
    expect(addTeamMemberBody.safeParse({ ...body, ...override }).success).toBe(false);
  });
});

describe("updateTeamMemberBody", () => {
  it("only takes roles that can log in", () => {
    expect(updateTeamMemberBody.safeParse({ role: "admin" }).success).toBe(true);
    expect(updateTeamMemberBody.safeParse({ role: "climber" }).success).toBe(false);
  });
});

describe("setUserPasswordBody", () => {
  it("applies the rules for a new password", () => {
    expect(setUserPasswordBody.safeParse({ password }).success).toBe(true);
    expect(setUserPasswordBody.safeParse({ password: "short" }).success).toBe(false);
  });
});
