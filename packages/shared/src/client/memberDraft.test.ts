import { describe, expect, it } from "vitest";
import type { MemberResponse } from "../types/member.js";
import {
  emptyMemberDraft,
  memberDraftFrom,
  newGuardianDraft,
  otherMembersOfGuardian,
  validateMemberDraft,
  withExistingGuardian,
  type MemberDraft,
} from "./memberDraft.js";

const today = new Date(2026, 10, 15);

const adult: MemberDraft = {
  ...emptyMemberDraft,
  name: "Marko",
  surname: "Babić",
  birthday: "1990-05-01",
};

describe("validateMemberDraft", () => {
  it("turns a valid draft into the request body, leaving empty optional fields out", () => {
    expect(validateMemberDraft(adult, today)).toEqual({
      ok: true,
      body: { name: "Marko", surname: "Babić", birthday: "1990-05-01", guardians: [] },
    });
  });

  it("reports each invalid field by its path", () => {
    const result = validateMemberDraft({ ...emptyMemberDraft, taxNumber: "123" }, today);
    expect(result).toEqual({
      ok: false,
      errors: { name: "name", taxNumber: "taxNumber" },
    });
  });

  it("accepts a member with only a name", () => {
    expect(validateMemberDraft({ ...emptyMemberDraft, name: "Marko" }, today)).toEqual({
      ok: true,
      body: { name: "Marko", guardians: [] },
    });
  });

  it("requires a surname for a member with an account", () => {
    expect(validateMemberDraft({ ...adult, surname: " " }, today, true)).toEqual({
      ok: false,
      errors: { surname: "surname" },
    });
  });

  it("requires a guardian for a member under 18", () => {
    const result = validateMemberDraft({ ...adult, birthday: "2008-11-16" }, today);
    expect(result).toEqual({ ok: false, errors: { guardians: "guardianRequired" } });
  });

  it("accepts a member without a birthday and without a guardian", () => {
    expect(validateMemberDraft({ ...adult, birthday: "" }, today)).toEqual({
      ok: true,
      body: { name: "Marko", surname: "Babić", guardians: [] },
    });
  });

  it("accepts a member who turns 18 today without a guardian", () => {
    expect(validateMemberDraft({ ...adult, birthday: "2008-11-15" }, today).ok).toBe(true);
  });

  it("rejects a birthday in the future or before 1900", () => {
    const guardians = [{ ...newGuardianDraft("a"), name: "Iva", surname: "Horvat" }];
    expect(validateMemberDraft({ ...adult, birthday: "2026-11-16", guardians }, today)).toEqual({
      ok: false,
      errors: { birthday: "birthday" },
    });
    expect(validateMemberDraft({ ...adult, birthday: "0990-05-01" }, today)).toEqual({
      ok: false,
      errors: { birthday: "birthday" },
    });
  });

  it("reports guardian fields by their index", () => {
    const guardian = { ...newGuardianDraft("a"), surname: "Horvat", email: "iva@" };
    const result = validateMemberDraft({ ...adult, guardians: [guardian] }, today);
    expect(result).toEqual({
      ok: false,
      errors: { "guardians.0.name": "name", "guardians.0.email": "email" },
    });
  });

  it("sends an existing guardian with its edited details", () => {
    const picked = { id: "3", name: "Maja", surname: "Golub", email: "maja@example.com", phone: null };
    const guardian = { ...withExistingGuardian(newGuardianDraft("a"), picked), surname: "", phone: "091 123 4567" };
    const result = validateMemberDraft({ ...adult, guardians: [guardian] }, today);
    expect(result.ok && result.body.guardians).toEqual([
      { kind: "existing", guardianId: "3", details: { name: "Maja", email: "maja@example.com", phone: "091 123 4567" } },
    ]);
  });

  it("reports an existing guardian's invalid details like a new guardian's", () => {
    const picked = { id: "3", name: "Maja", surname: null, email: null, phone: null };
    const guardian = { ...withExistingGuardian(newGuardianDraft("a"), picked), name: "", email: "maja@" };
    expect(validateMemberDraft({ ...adult, guardians: [guardian] }, today)).toEqual({
      ok: false,
      errors: { "guardians.0.name": "name", "guardians.0.email": "email" },
    });
  });

  it("clears the choice and the details when no guardian is picked", () => {
    const picked = { id: "3", name: "Maja", surname: "Golub", email: null, phone: null };
    const guardian = withExistingGuardian(withExistingGuardian(newGuardianDraft("a"), picked), undefined);
    expect(guardian).toMatchObject({ kind: "existing", guardianId: "", name: "", surname: "" });
  });

  it("lists the other members of a guardian", () => {
    const guardian = {
      id: "3",
      name: "Maja",
      surname: "Golub",
      email: null,
      phone: null,
      members: [
        { id: "7", name: "Lovro", surname: "Golub" },
        { id: "8", name: "Mia", surname: "Golub" },
      ],
    };
    expect(otherMembersOfGuardian(guardian, "7")).toEqual([{ id: "8", name: "Mia", surname: "Golub" }]);
    expect(otherMembersOfGuardian(guardian, undefined)).toHaveLength(2);
  });

  it("accepts a new guardian without a surname", () => {
    const guardian = { ...newGuardianDraft("a"), name: "Iva Horvat" };
    const result = validateMemberDraft({ ...adult, guardians: [guardian] }, today);
    expect(result.ok && result.body.guardians).toEqual([{ kind: "new", name: "Iva Horvat" }]);
  });
});

describe("editing a member", () => {
  const member: MemberResponse = {
    id: "7",
    orgId: "1",
    name: "Lovro",
    surname: "Golub",
    birthday: "2016-04-02",
    taxNumber: null,
    email: null,
    phone: "+385 91 000 0000",
    guardians: [{ id: "3", name: "Maja", surname: "Golub", email: null, phone: null }],
    user: null,
    isNew: false,
    createdAt: "2026-11-15T17:00:00.000Z",
  };

  it("starts the draft from the member, with its guardians as existing ones", () => {
    const draft = memberDraftFrom(member);
    expect(draft).toMatchObject({ name: "Lovro", taxNumber: "", email: "", phone: "+385 91 000 0000" });
    expect(draft.guardians).toMatchObject([
      { kind: "existing", guardianId: "3", name: "Maja", surname: "Golub", email: "", phone: "" },
    ]);
  });

  it("turns the unchanged draft into an update body", () => {
    const validation = validateMemberDraft(memberDraftFrom(member), today);
    if (!validation.ok) {
      throw new Error("expected a valid draft");
    }
    expect(validation.body).toEqual({
      name: "Lovro",
      surname: "Golub",
      birthday: "2016-04-02",
      phone: "+385 91 000 0000",
      guardians: [{ kind: "existing", guardianId: "3", details: { name: "Maja", surname: "Golub" } }],
    });
  });
});
