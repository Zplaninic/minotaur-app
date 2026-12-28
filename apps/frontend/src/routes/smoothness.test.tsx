import type { MeResponse, RouteResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { createAppQueryClient } from "../api/queryClient";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const climber: MeResponse = {
  userId: "9",
  name: "Iva",
  surname: "Climber",
  email: "iva@example.com",
  role: "climber",
  org: { id: "1", name: "SPK Minotaur" },
};

const route: RouteResponse = {
  id: "1",
  name: "Prvi korak",
  grade: "6b",
  gradeBand: null,
  setter: { id: "5", name: "Lana", surname: "Setter" },
  setOn: "2026-12-01",
  strippedAt: null,
  photo: null,
  holdCount: 0,
  sendCount: 3,
  setupProblems: [],
  myBestStatus: "redpoint",
  communityGrade: null,
  gradeVotes: 0,
  averageRating: null,
  ratingCount: 0,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const never = new Promise<never>(() => undefined);
let me: MeResponse | null = climber;

beforeEach(() => {
  me = climber;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path) => {
    if (path === "/me") {
      if (me === null) {
        throw new ApiError("UNAUTHORIZED", 401);
      }
      return me;
    }
    if (path === "/routes") {
      return { items: [route] };
    }
    if (path === "/grade-bands" || path.startsWith("/routes/setters")) {
      return { items: [] };
    }
    // Filtered lists, and everything about a single route, never answer.
    return never;
  });
});

// The app's own query client, as main.tsx sets it up, so the loaders run.
const renderApp = (entry: string) => {
  const queryClient = createAppQueryClient();
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [entry] }), queryClient });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const paths = () => fetchMock.mock.calls.map(([path]) => path);

describe("moving between pages", () => {
  it("shows a route from the list at once, while its details still load", async () => {
    renderApp("/routes");
    fireEvent.click(await screen.findByRole("link", { name: "Prvi korak" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Prvi korak" })).toBeInTheDocument();
    expect(screen.queryByText(t("route.loading"))).not.toBeInTheDocument();
  });

  it("shows a loader in place of a page that is slow to arrive", async () => {
    const router = renderApp("/routes");
    await screen.findByRole("heading", { level: 1, name: t("nav.routes") });
    const account = router.routesById["/app/account"];
    const { loader } = account.options;
    let arrive: () => void = () => undefined;
    account.options.loader = () => new Promise<void>((resolve) => {
      arrive = resolve;
    });
    try {
      void router.navigate({ to: "/account" });
      expect(await screen.findByText(t("nav.opening"))).toBeInTheDocument();
      arrive();
      expect(await screen.findByRole("heading", { level: 1, name: t("account.title") })).toBeInTheDocument();
    } finally {
      // The routes are shared by every test in this file.
      account.options.loader = loader;
    }
  });

  it("shows the wall gray from the start, so it does not change color once the holds arrive", async () => {
    const fallback = fetchMock.getMockImplementation();
    const listed = { ...route, photo: { version: "a.jpg", width: 1200, height: 1600 }, holdCount: 4 };
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes" ? { items: [listed] } : fallback?.(path, schema, init),
    );
    renderApp("/routes");
    fireEvent.click(await screen.findByRole("link", { name: "Prvi korak" }));
    const photo = await screen.findByTitle(t("route.photoLabel", { title: "Prvi korak" }));
    expect(photo.closest("svg")?.querySelector("image")).toHaveAttribute("filter");
  });

  it("names each page in the browser tab and moves the focus to its title", async () => {
    renderApp("/routes");
    const link = await screen.findByRole("link", { name: "Prvi korak" });
    await waitFor(() => expect(document.title).toBe(`${t("nav.routes")} - ${t("app.name")}`));
    fireEvent.click(link);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: "Prvi korak" })).toHaveFocus());
    expect(document.title).toBe(`${t("pageTitle.route")} - ${t("app.name")}`);
  });

  it("skips the menu with its first link", async () => {
    renderApp("/routes");
    fireEvent.click(await screen.findByRole("link", { name: t("nav.skip") }));
    expect(screen.getByRole("main")).toHaveFocus();
  });

  it("loads a route when its link is pointed at", async () => {
    renderApp("/routes");
    fireEvent.mouseOver(await screen.findByRole("link", { name: "Prvi korak" }));
    await waitFor(() => expect(paths()).toEqual(expect.arrayContaining(["/routes/1", "/routes/1/logs", "/routes/1/comments"])));
  });

  it("keeps the routes on screen while a sorted list loads", async () => {
    const router = renderApp("/routes");
    await screen.findByRole("link", { name: "Prvi korak" });
    await router.navigate({ to: "/routes", search: { sort: "popular" } });
    await waitFor(() => expect(paths()).toContain("/routes?sort=popular"));
    expect(screen.getByRole("link", { name: "Prvi korak" })).toBeInTheDocument();
  });

  it("loads the months beside an attendance sheet, but none before December 2026", async () => {
    me = { ...climber, role: "trainer" };
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path.startsWith("/groups/1/attendance") ? { sessions: [], members: [] } : answer?.(path, schema, init),
    );
    const router = renderApp("/routes");
    await screen.findByRole("link", { name: "Prvi korak" });
    await router.navigate({ to: "/groups/$groupId/attendance", params: { groupId: "1" }, search: { month: "2026-12" } });
    await waitFor(() => expect(paths()).toContain("/groups/1/attendance?month=2027-01"));
    expect(paths()).not.toContain("/groups/1/attendance?month=2026-11");
  });

  it("asks for nothing a climber may not see", async () => {
    renderApp("/");
    await screen.findByRole("link", { name: "Prvi korak" });
    expect(paths()).not.toContain("/dashboard");
    expect(paths()).not.toContain("/groups");
  });

  it("still sends a logged-out visitor to the login page", async () => {
    me = null;
    renderApp("/routes");
    expect(await screen.findByRole("button", { name: t("login.submit") })).toBeInTheDocument();
  });
});
