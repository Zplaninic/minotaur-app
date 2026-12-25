import { describe, expect, it } from "vitest";
import { createHoldColorBody } from "./holdColor.js";
import {
  createRouteCommentBody,
  MAX_ROUTE_COMMENT_LENGTH,
  canLogFlash,
  climbDateBounds,
  communityGrade,
  createRouteBody,
  createRouteLogBody,
  FRENCH_GRADES,
  gradesBetween,
  holdsProblems,
  listRoutesQuery,
  routeHold,
} from "./route.js";

const route = { grade: "6a+", setterId: "2", setOn: "2026-12-20" };

describe("createRouteCommentBody", () => {
  it("trims the text", () => {
    expect(createRouteCommentBody.parse({ text: "  Hold 3 spins  " })).toEqual({ text: "Hold 3 spins" });
  });

  it("refuses an empty or too long text", () => {
    expect(createRouteCommentBody.safeParse({ text: "   " }).success).toBe(false);
    expect(createRouteCommentBody.safeParse({ text: "a".repeat(MAX_ROUTE_COMMENT_LENGTH + 1) }).success).toBe(false);
    expect(createRouteCommentBody.safeParse({ text: "a".repeat(MAX_ROUTE_COMMENT_LENGTH) }).success).toBe(true);
  });
});

describe("FRENCH_GRADES", () => {
  it("runs from 3 to 7b with plus grades in between", () => {
    expect(FRENCH_GRADES.slice(0, 5)).toEqual(["3", "3+", "4", "4+", "5a"]);
    expect(FRENCH_GRADES.at(-1)).toBe("7b");
    expect(FRENCH_GRADES.slice(4, 9)).toEqual(["5a", "5b", "5c", "6a", "6a+"]);
  });
});

describe("gradesBetween", () => {
  it("includes both ends", () => {
    expect(gradesBetween("6a", "6b")).toEqual(["6a", "6a+", "6b"]);
  });

  it("leaves a missing end open", () => {
    expect(gradesBetween("7a+")).toEqual(["7a+", "7b"]);
    expect(gradesBetween(undefined, "3+")).toEqual(["3", "3+"]);
  });
});

describe("createRouteBody", () => {
  it("turns a blank name into no name", () => {
    expect(createRouteBody.parse({ ...route, name: "  " }).name).toBeNull();
  });

  it("defaults to no name and no hold color", () => {
    expect(createRouteBody.parse(route)).toMatchObject({ name: null, holdColorId: null });
  });

  it.each([
    ["a grade not on the French scale", { grade: "V5" }],
    ["a set date that is not a date", { setOn: "yesterday" }],
    ["no setter", { setterId: "" }],
  ])("rejects %s", (_label, override) => {
    expect(createRouteBody.safeParse({ ...route, ...override }).success).toBe(false);
  });
});

describe("routeHold", () => {
  it("accepts an ellipse inside the photo", () => {
    expect(routeHold.safeParse({ role: "start", cx: 0.5, cy: 0.25, rx: 0.03, ry: 0.02 }).success).toBe(true);
  });

  it.each([
    ["a center outside the photo", { cx: 1.2 }],
    ["a zero radius", { rx: 0 }],
    ["an unknown role", { role: "knee" }],
  ])("rejects %s", (_label, override) => {
    expect(routeHold.safeParse({ role: "hand", cx: 0.5, cy: 0.5, rx: 0.02, ry: 0.02, ...override }).success).toBe(false);
  });
});

describe("holdsProblems", () => {
  const holds = (...roles: ("start" | "hand" | "finish")[]) => roles.map((role) => ({ role }));

  it("finds none with one or two start and finish holds", () => {
    expect(holdsProblems(holds("start", "hand", "finish"))).toEqual([]);
    expect(holdsProblems(holds("start", "start", "hand", "finish", "finish"))).toEqual([]);
  });

  it("asks for a start and a finish", () => {
    expect(holdsProblems([])).toEqual(["noStart", "noFinish"]);
    expect(holdsProblems(holds("start", "hand"))).toEqual(["noFinish"]);
  });

  it("allows at most two of each", () => {
    expect(holdsProblems(holds("start", "start", "start", "finish", "finish", "finish"))).toEqual([
      "tooManyStarts",
      "tooManyFinishes",
    ]);
  });
});

describe("canLogFlash", () => {
  it("allows a flash only as the first log", () => {
    expect(canLogFlash(null)).toBe(true);
    expect(canLogFlash("attempt")).toBe(false);
  });
});

describe("climbDateBounds", () => {
  it("runs from the set day to today", () => {
    expect(climbDateBounds({ setOn: "2026-12-01", strippedOn: null }, "2026-12-20")).toEqual({
      min: "2026-12-01",
      max: "2026-12-20",
    });
  });

  it("ends on the strip day of a stripped route", () => {
    expect(climbDateBounds({ setOn: "2026-12-01", strippedOn: "2026-12-10" }, "2026-12-20").max).toBe("2026-12-10");
  });
});

describe("listRoutesQuery", () => {
  it("accepts a known sort and rejects others", () => {
    expect(listRoutesQuery.parse({ sort: "gradeDesc" }).sort).toBe("gradeDesc");
    expect(listRoutesQuery.safeParse({ sort: "hardest" }).success).toBe(false);
  });

  it("filters by the member's status, or routes without a log", () => {
    expect(listRoutesQuery.parse({ myStatus: "none" }).myStatus).toBe("none");
    expect(listRoutesQuery.safeParse({ myStatus: "sent-ish" }).success).toBe(false);
  });
});

describe("createHoldColorBody", () => {
  it("stores the color in lowercase", () => {
    expect(createHoldColorBody.parse({ name: "Yellow", hex: "#FFD400" }).hex).toBe("#ffd400");
  });

  it("rejects a color that is not #rrggbb", () => {
    expect(createHoldColorBody.safeParse({ name: "Yellow", hex: "yellow" }).success).toBe(false);
  });
});

describe("communityGrade", () => {
  it("is null without grades", () => {
    expect(communityGrade([])).toBeNull();
  });

  it("rounds the mean place on the scale to the nearest grade", () => {
    expect(communityGrade(["6a", "6b"])).toBe("6a+");
    expect(communityGrade(["6a", "6a", "6b"])).toBe("6a+");
    expect(communityGrade(["5c", "6a", "6a"])).toBe("6a");
  });
});

describe("createRouteLogBody", () => {
  it("accepts a grade and a rating on a send", () => {
    expect(createRouteLogBody.safeParse({ status: "sent", climbedOn: "2026-12-01", grade: "6a", rating: 4 }).success).toBe(true);
  });

  it("accepts a rating without a send", () => {
    expect(createRouteLogBody.safeParse({ status: "project", climbedOn: "2026-12-01", rating: 2 }).success).toBe(true);
  });

  it("rejects a grade without a send", () => {
    const result = createRouteLogBody.safeParse({ status: "attempt", climbedOn: "2026-12-01", grade: "6a" });
    expect(result.error?.issues[0]?.path).toEqual(["grade"]);
  });

  it("rejects a rating outside 1 to 5", () => {
    expect(createRouteLogBody.safeParse({ status: "sent", climbedOn: "2026-12-01", rating: 6 }).success).toBe(false);
    expect(createRouteLogBody.safeParse({ status: "sent", climbedOn: "2026-12-01", rating: 2.5 }).success).toBe(false);
  });
});
