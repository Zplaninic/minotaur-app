import { describe, expect, it } from "vitest";
import { createMemberBody, listMembersQuery, memberResponse, setMemberNewBody } from "./member.js";

const validBody = {
  name: "Ana",
  surname: "Horvat",
  birthday: "2014-03-12",
};

describe("createMemberBody", () => {
  it("accepts the required fields and defaults guardians to an empty list", () => {
    expect(createMemberBody.parse(validBody)).toEqual({ ...validBody, guardians: [] });
  });

  it("accepts a member without a birthday", () => {
    const { birthday: _birthday, ...withoutBirthday } = validBody;
    expect(createMemberBody.safeParse(withoutBirthday).success).toBe(true);
  });

  it("rejects a birthday before 1900", () => {
    expect(createMemberBody.safeParse({ ...validBody, birthday: "0001-01-01" }).success).toBe(false);
    expect(createMemberBody.safeParse({ ...validBody, birthday: "1900-01-01" }).success).toBe(true);
  });

  it("trims names", () => {
    expect(createMemberBody.parse({ ...validBody, name: "  Ana " }).name).toBe("Ana");
  });

  it("accepts new and existing guardians", () => {
    const guardians = [
      { kind: "existing", guardianId: "3" },
      { kind: "new", name: "Iva", surname: "Horvat", phone: "+385 91 123 4567" },
    ];
    expect(createMemberBody.parse({ ...validBody, guardians }).guardians).toEqual(guardians);
  });

  it("rejects the same existing guardian twice", () => {
    const guardians = [
      { kind: "existing", guardianId: "3" },
      { kind: "existing", guardianId: "3" },
    ];
    expect(createMemberBody.safeParse({ ...validBody, guardians }).success).toBe(false);
  });

  it.each([
    ["an empty name", { name: " " }],
    ["a birthday that is not a date", { birthday: "12.03.2014" }],
    ["a tax number with 10 digits", { taxNumber: "1234567890" }],
    ["a tax number with letters", { taxNumber: "1234567890a" }],
    ["an invalid email", { email: "ana@" }],
    ["an invalid phone", { phone: "call me" }],
  ])("rejects %s", (_label, override) => {
    expect(createMemberBody.safeParse({ ...validBody, ...override }).success).toBe(false);
  });

  it("accepts an 11 digit tax number starting with 0", () => {
    expect(createMemberBody.parse({ ...validBody, taxNumber: "01234567890" }).taxNumber).toBe("01234567890");
  });
});

describe("memberResponse", () => {
  it("requires an ISO datetime for createdAt", () => {
    const value = {
      id: "1",
      orgId: "1",
      name: "Ana",
      surname: "Horvat",
      birthday: "2014-03-12",
      role: "child",
      taxNumber: null,
      email: null,
      phone: null,
      guardians: [],
      isNew: false,
      createdAt: "2026-11-15T17:00:22.251Z",
    };
    expect(memberResponse.parse(value)).toEqual(value);
    expect(memberResponse.safeParse({ ...value, createdAt: "2026-11-15" }).success).toBe(false);
  });
});

describe("email", () => {
  it("is trimmed and stored lowercase", () => {
    expect(createMemberBody.parse({ ...validBody, email: " Ana@Example.COM " }).email).toBe("ana@example.com");
  });
});

describe("listMembersQuery", () => {
  it("reads the unpaid filter from the query string", () => {
    expect(listMembersQuery.parse({ unpaid: "true" }).unpaid).toBe(true);
    expect(listMembersQuery.parse({}).unpaid).toBeUndefined();
    expect(listMembersQuery.safeParse({ unpaid: "maybe" }).success).toBe(false);
  });
});

describe("setMemberNewBody", () => {
  it("needs a boolean", () => {
    expect(setMemberNewBody.parse({ isNew: true })).toEqual({ isNew: true });
    expect(setMemberNewBody.safeParse({ isNew: "yes" }).success).toBe(false);
    expect(setMemberNewBody.safeParse({}).success).toBe(false);
  });
});
