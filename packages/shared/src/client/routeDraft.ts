import { createRouteBody, type CreateRouteBody, type RouteResponse } from "../types/route.js";

// Form state for the route form. Ids are "" when nothing is chosen.
export type RouteDraft = {
  name: string;
  grade: string;
  setterId: string;
  setOn: string;
};

// Apps turn these codes into their own messages.
export type RouteFieldError = "name" | "grade" | "setter" | "setOn" | "setOnFuture" | "invalid";

// Keyed by field: "name", "grade", "setterId", "setOn".
export type RouteFieldErrors = Partial<Record<string, RouteFieldError>>;

export type RouteDraftValidation = { ok: true; body: CreateRouteBody } | { ok: false; errors: RouteFieldErrors };

// A new route is set today by the member filling in the form.
export const emptyRouteDraft = (setterId: string, today: string): RouteDraft => ({
  name: "",
  grade: "",
  setterId,
  setOn: today,
});

export const routeToDraft = (route: RouteResponse): RouteDraft => ({
  name: route.name ?? "",
  grade: route.grade,
  setterId: route.setter.id,
  setOn: route.setOn,
});

const fieldErrors: Partial<Record<string, RouteFieldError>> = {
  name: "name",
  grade: "grade",
  setterId: "setter",
  setOn: "setOn",
};

// A route is set on today at the latest.
export const validateRouteDraft = (draft: RouteDraft, today: string): RouteDraftValidation => {
  const result = createRouteBody.safeParse(draft);
  if (result.success) {
    return result.data.setOn > today ? { ok: false, errors: { setOn: "setOnFuture" } } : { ok: true, body: result.data };
  }
  const errors: RouteFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "");
    errors[field] ??= fieldErrors[field] ?? "invalid";
  }
  return { ok: false, errors };
};
