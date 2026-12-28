import { describe, expect, it } from "vitest";
import { validateGradeBandDraft } from "./gradeBandDraft.js";
import { emptyRouteDraft, validateRouteDraft } from "./routeDraft.js";
import { mySend, myRouteVote, newRoutesFrom, routePhotoPath } from "./routes.js";

describe("validateRouteDraft", () => {
  it("builds the request body from a filled draft", () => {
    const draft = { ...emptyRouteDraft("2", "2026-12-20"), grade: "7a" };
    expect(validateRouteDraft(draft, "2026-12-20")).toEqual({
      ok: true,
      body: { name: null, grade: "7a", setterId: "2", setOn: "2026-12-20" },
    });
  });

  it("names the missing grade", () => {
    expect(validateRouteDraft(emptyRouteDraft("2", "2026-12-20"), "2026-12-20")).toEqual({
      ok: false,
      errors: { grade: "grade" },
    });
  });

  it("refuses a set day after today", () => {
    const draft = { ...emptyRouteDraft("2", "2026-12-21"), grade: "7a" };
    expect(validateRouteDraft(draft, "2026-12-20")).toEqual({ ok: false, errors: { setOn: "setOnFuture" } });
  });
});

describe("validateGradeBandDraft", () => {
  it("names a color that is not #rrggbb and a missing grade", () => {
    expect(validateGradeBandDraft({ name: "Pink", hex: "pink", gradeFrom: "6a", gradeTo: "" })).toEqual({
      ok: false,
      errors: { hex: "hex", gradeTo: "gradeTo" },
    });
  });

  it("names the end of a range below its start", () => {
    expect(validateGradeBandDraft({ name: "Pink", hex: "#ff00ff", gradeFrom: "6b", gradeTo: "6a" })).toEqual({
      ok: false,
      errors: { gradeTo: "gradeTo" },
    });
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
    expect(routePhotoPath("4", "a", "small")).toBe("/routes/4/photo?v=a&size=small");
  });
});

describe("myRouteVote", () => {
  const log = (id: string, userId: string, grade: "6a" | "6b" | null, rating: number | null) => ({
    id,
    user: { id: userId, name: "Ana", surname: "Horvat" },
    status: "redpoint" as const,
    climbedOn: "2026-12-20",
    grade,
    rating,
    createdAt: "2026-12-20T10:00:00.000Z",
  });

  it("takes the user's newest grade and newest rating, each from a log that has one", () => {
    const logs = [log("4", "2", null, 3), log("3", "1", "6b", null), log("2", "2", "6a", 5), log("1", "2", "6b", 4)];
    expect(myRouteVote(logs, "2")).toEqual({ grade: "6a", rating: 3 });
  });

  it("is empty without logs of the user", () => {
    expect(myRouteVote([log("1", "1", "6b", 4)], "2")).toEqual({ grade: null, rating: null });
  });
});

describe("mySend", () => {
  const log = (id: string, userId: string, status: "flash" | "redpoint" | "attempt") => ({
    id,
    user: { id: userId, name: "Ana", surname: "Horvat" },
    status,
    climbedOn: "2026-12-20",
    grade: null,
    rating: null,
    createdAt: "2026-12-20T10:00:00.000Z",
  });

  it("finds the user's send, not their attempts or someone else's send", () => {
    const logs = [log("3", "1", "redpoint"), log("2", "2", "attempt"), log("1", "2", "flash")];
    expect(mySend(logs, "2")?.id).toBe("1");
    expect(mySend([log("2", "2", "attempt")], "2")).toBeNull();
  });
});
