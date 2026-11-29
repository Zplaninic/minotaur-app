import { describe, expect, it } from "vitest";
import { emptyTeamMemberDraft, validateTeamMemberDraft, validateTeamPassword } from "./teamMemberDraft.js";

const password = "a long enough password";

describe("validateTeamMemberDraft", () => {
  it("turns a new person into a request body", () => {
    const draft = { ...emptyTeamMemberDraft, name: "Ana", surname: "Horvat", email: "Ana@example.com", password };
    expect(validateTeamMemberDraft(draft)).toEqual({
      ok: true,
      body: { kind: "new", name: "Ana", surname: "Horvat", email: "ana@example.com", role: "trainer", password },
    });
  });

  it("sends only the member, role and password for an existing member", () => {
    const draft = { ...emptyTeamMemberDraft, kind: "existing" as const, memberId: "7", role: "admin" as const, password };
    expect(validateTeamMemberDraft(draft)).toEqual({
      ok: true,
      body: { kind: "existing", memberId: "7", role: "admin", password },
    });
  });

  it("reports every invalid field of a new person", () => {
    expect(validateTeamMemberDraft({ ...emptyTeamMemberDraft, email: "ana@", password: "short" })).toEqual({
      ok: false,
      errors: { name: "name", surname: "surname", email: "email", password: "password" },
    });
  });

  it("asks for a member when none is chosen", () => {
    const draft = { ...emptyTeamMemberDraft, kind: "existing" as const, password };
    expect(validateTeamMemberDraft(draft)).toEqual({ ok: false, errors: { memberId: "memberId" } });
  });
});

describe("validateTeamPassword", () => {
  it("applies the rules for a new password", () => {
    expect(validateTeamPassword(password)).toEqual({ ok: true, body: { password } });
    expect(validateTeamPassword("short")).toEqual({ ok: false, error: "password" });
  });
});
