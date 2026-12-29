import type { MeResponse, RouteDetailResponse } from "@repo/shared";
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

const me: MeResponse = {
  userId: "9",
  name: "Iva",
  surname: "Trainer",
  email: "iva@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};

const routeNamed = (id: string, name: string): RouteDetailResponse => ({
  id,
  name,
  grade: "6b",
  gradeBand: null,
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: { version: `${id}.jpg`, width: 1200, height: 1600 },
  holdCount: 0,
  sendCount: 0,
  setupProblems: [],
  myBestStatus: null,
  communityGrade: null,
  gradeVotes: 0,
  averageRating: null,
  ratingCount: 0,
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  logCounts: { flash: 0, redpoint: 0 },
  holds: [],
});

let routes: RouteDetailResponse[];

beforeEach(() => {
  // The list's order, which is not the order of the ids.
  routes = [routeNamed("3", "Alfa"), routeNamed("1", "Beta"), routeNamed("2", "Gama")];
  vi.stubGlobal("scrollTo", vi.fn());
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (path === "/routes") {
      return { items: routes };
    }
    if (path === "/routes?myStatus=none") {
      return { items: routes.filter((route) => route.myBestStatus === null) };
    }
    if (path.endsWith("/logs") && init?.method === "POST") {
      const id = path.split("/")[2];
      routes = routes.map((route) => (route.id === id ? { ...route, myBestStatus: "flash" } : route));
      return {};
    }
    if (path === "/grade-bands" || path.startsWith("/routes/setters") || /\/(logs|comments)$/.test(path)) {
      return { items: [] };
    }
    const route = routes.find((item) => path === `/routes/${item.id}`);
    if (route) {
      return route;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderApp = (entry: string) => {
  const queryClient = createAppQueryClient();
  const history = createMemoryHistory({ initialEntries: [entry] });
  const router = createAppRouter({ history, queryClient });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const heading = (name: string) => screen.findByRole("heading", { level: 1, name });
const position = (at: number, total = 3) =>
  screen.findByText(t("route.positionLabel", { position: String(at), total: String(total) }));

const swipePhoto = (name: string, from: { x: number; y: number }, to: { x: number; y: number }) => {
  const photo = screen.getByRole("button", { name: t("route.openPhoto", { title: name }) });
  fireEvent.touchStart(photo, { touches: [{ clientX: from.x, clientY: from.y }] });
  fireEvent.touchMove(photo, { touches: [{ clientX: to.x, clientY: to.y }] });
  fireEvent.touchEnd(photo, { touches: [] });
};

describe("moving between routes", () => {
  it("steps through the list's order and goes back to the list at once", async () => {
    const router = renderApp("/routes");
    fireEvent.click(await screen.findByRole("link", { name: "Alfa" }));
    await heading("Alfa");
    await position(1);
    expect(screen.queryByRole("link", { name: t("route.previous") })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: t("route.next") }));
    await heading("Beta");
    fireEvent.click(screen.getByRole("link", { name: t("route.next") }));
    await heading("Gama");
    await position(3);
    expect(screen.queryByRole("link", { name: t("route.next") })).not.toBeInTheDocument();

    router.history.back();
    await waitFor(() => expect(router.state.location.pathname).toBe("/routes"));
  });

  it("keeps the order after a send drops the route from the filtered list", async () => {
    renderApp("/routes?myStatus=none");
    fireEvent.click(await screen.findByRole("link", { name: "Beta" }));
    await heading("Beta");
    fireEvent.click(await screen.findByLabelText(t("ascentStatus.flash")));
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    await waitFor(() => expect(routes[1]?.myBestStatus).toBe("flash"));

    await position(2);
    fireEvent.click(screen.getByRole("link", { name: t("route.next") }));
    await heading("Gama");
    await position(3);
  });

  it("uses the whole list for a route opened from a link, and loads the ones beside it ahead", async () => {
    renderApp("/routes/1");
    await heading("Beta");
    await position(2);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/routes/2", expect.anything()));
    expect(fetchMock).toHaveBeenCalledWith("/routes/3", expect.anything());
  });

  it("shows no arrows for a route that is not in the list", async () => {
    const stripped = { ...routeNamed("7", "Delta"), strippedAt: "2026-12-20T10:00:00.000Z" };
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/7" ? stripped : fallback?.(path, schema, init),
    );
    renderApp("/routes/7");
    await heading("Delta");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("/routes", expect.anything()));
    expect(screen.queryByRole("navigation", { name: t("route.pager") })).not.toBeInTheDocument();
  });

  it("follows the arrow keys, except in a field, with a modifier or under a popup", async () => {
    renderApp("/routes/1");
    await heading("Beta");
    await position(2);
    fireEvent.keyDown(screen.getByLabelText(t("routeComment.text")), { key: "ArrowRight" });
    fireEvent.keyDown(document.body, { key: "ArrowRight", altKey: true });
    fireEvent.click(screen.getByRole("button", { name: t("route.openPhoto", { title: "Beta" }) }));
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("button", { name: t("common.close") }));
    await position(2);

    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    await heading("Gama");
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    await heading("Beta");
  });

  it("starts each route with an empty comment", async () => {
    renderApp("/routes/1");
    await heading("Beta");
    await position(2);
    fireEvent.change(screen.getByLabelText(t("routeComment.text")), { target: { value: "For Beta" } });
    fireEvent.click(screen.getByRole("link", { name: t("route.next") }));
    await heading("Gama");
    expect(screen.getByLabelText(t("routeComment.text"))).toHaveValue("");
  });

  it("follows a sideways swipe on the photo, not a scroll, a short one or one from the edge", async () => {
    renderApp("/routes/1");
    await heading("Beta");
    await position(2);
    swipePhoto("Beta", { x: 300, y: 300 }, { x: 260, y: 100 });
    swipePhoto("Beta", { x: 300, y: 300 }, { x: 270, y: 300 });
    swipePhoto("Beta", { x: 5, y: 300 }, { x: 250, y: 300 });
    await position(2);

    swipePhoto("Beta", { x: 300, y: 300 }, { x: 150, y: 310 });
    await heading("Gama");
    swipePhoto("Gama", { x: 100, y: 300 }, { x: 250, y: 310 });
    await heading("Beta");
  });
});
