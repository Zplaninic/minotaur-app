import { describe, expect, it } from "vitest";
import { emptyRouteDraft, validateRouteDraft } from "./routeDraft.js";
import { validateHoldColorDraft, validateSectorDraft } from "./sectorDraft.js";
import { newRoutesFrom, routePhotoPath } from "./routes.js";

describe("validateRouteDraft", () => {
  it("builds the request body from a filled draft", () => {
    const draft = { ...emptyRouteDraft("2", "2026-12-20"), sectorId: "1", grade: "7a" };
    expect(validateRouteDraft(draft)).toEqual({
      ok: true,
      body: { sectorId: "1", name: null, grade: "7a", holdColorId: null, setterId: "2", setOn: "2026-12-20" },
    });
  });

  it("names the missing sector and grade", () => {
    expect(validateRouteDraft(emptyRouteDraft("2", "2026-12-20"))).toEqual({
      ok: false,
      errors: { sectorId: "sector", grade: "grade" },
    });
  });
});

describe("validateSectorDraft and validateHoldColorDraft", () => {
  it("rejects a blank sector name", () => {
    expect(validateSectorDraft(" ")).toEqual({ ok: false, error: "name" });
  });

  it("names a color that is not #rrggbb", () => {
    expect(validateHoldColorDraft({ name: "Pink", hex: "pink" })).toEqual({ ok: false, errors: { hex: "hex" } });
  });
});

describe("newRoutesFrom", () => {
  it("is six days before today, so the week includes today", () => {
    expect(newRoutesFrom("2026-12-03")).toBe("2026-11-27");
  });
});

describe("routePhotoPath", () => {
  it("carries the photo version", () => {
    expect(routePhotoPath("4", "a b")).toBe("/routes/4/photo?v=a%20b");
  });
});
