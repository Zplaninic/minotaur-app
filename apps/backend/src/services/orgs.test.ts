import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { resetDb } from "../../test/db.js";
import { prisma } from "../db/client.js";
import { createOrg } from "./orgs.js";

beforeEach(async () => {
  await resetDb(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

const acme = { name: " Acme Climbing ", contactName: " Ana Horvat ", email: " Club@Acme.Example.com " };

describe("createOrg", () => {
  it("creates an org with trimmed values and a lowercase email", async () => {
    const id = await createOrg(prisma, acme);
    expect(await prisma.org.findUnique({ where: { id } })).toMatchObject({
      name: "Acme Climbing",
      contactName: "Ana Horvat",
      email: "club@acme.example.com",
    });
  });

  it("lets two orgs have the same name", async () => {
    const first = await createOrg(prisma, acme);
    const second = await createOrg(prisma, acme);
    expect(second).not.toBe(first);
  });

  it.each([
    ["a blank name", { ...acme, name: "  " }, "name"],
    ["a blank contact name", { ...acme, contactName: "" }, "contactName"],
    ["an invalid email", { ...acme, email: "not-an-email" }, "email"],
  ])("rejects %s", async (_case, input, field) => {
    await expect(createOrg(prisma, input)).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: `Invalid org: ${field}` });
    expect(await prisma.org.count()).toBe(0);
  });
});
