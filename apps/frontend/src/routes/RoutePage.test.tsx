import type { MeResponse, RouteDetailResponse } from "@repo/shared";
import { ApiError, toIsoDate } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { formatCalendarDate } from "../lib/format";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const trainer: MeResponse = {
  userId: "9",
  name: "Iva",
  surname: "Trainer",
  email: "iva@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};

const route: RouteDetailResponse = {
  id: "1",
  name: "Prvi korak",
  grade: "6b",
  holdColor: null,
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: { version: "abc.jpg", width: 1200, height: 1600 },
  holdCount: 2,
  sendCount: 0,
  setupProblems: ["noFinish"],
  myBestStatus: null,
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  holds: [
    { role: "start", cx: 0.4, cy: 0.9, rx: 0.03, ry: 0.02 },
    { role: "hand", cx: 0.5, cy: 0.5, rx: 0.03, ry: 0.02 },
  ],
};

const otherLog = {
  id: "5",
  user: { id: "2", name: "Petra", surname: "Kovač" },
  status: "project" as const,
  climbedOn: "2026-12-18",
  createdAt: "2026-12-18T10:00:00.000Z",
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return trainer;
    }
    if (path === "/routes/1") {
      return route;
    }
    if (path === "/routes/1/logs" && init?.method === "POST") {
      return { ...otherLog, id: "6", user: route.setter, status: "flash" };
    }
    if (path === "/routes/1/logs") {
      return { items: [otherLog] };
    }
    if (path === "/routes/1/holds") {
      return route;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter(createMemoryHistory({ initialEntries: ["/routes/1"] }))} />
    </QueryClientProvider>,
  );

const photoLabel = t("route.photoLabel", { title: "Prvi korak" });


describe("RoutePage", () => {
  it("shows the photo with its holds, the details and the logs", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: /Prvi korak/ })).toBeInTheDocument();
    const photo = screen.getByTitle(photoLabel).closest("svg") as SVGSVGElement;
    expect(photo.querySelector("image")?.getAttribute("href")).toBe("/api/routes/1/photo?v=abc.jpg");
    // The clip path keeps one ellipse per hold in color.
    expect(photo.querySelectorAll("clipPath ellipse")).toHaveLength(2);
    expect(screen.getByRole("list", { name: t("route.legend") })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: t("route.setupProblems") })).toHaveTextContent(
      t("routeSetup.problem.noFinish"),
    );
    expect(await screen.findByText("Petra Kovač")).toBeInTheDocument();
  });

  it("switches the photo between highlighted holds and full color", async () => {
    renderPage();
    const highlight = await screen.findByRole("button", { name: t("route.view.highlight") });
    const fullColor = screen.getByRole("button", { name: t("route.view.fullColor") });
    const photo = screen.getByTitle(photoLabel).closest("svg") as SVGSVGElement;
    expect(highlight).toHaveAttribute("aria-pressed", "true");
    expect(photo.querySelector("image")).toHaveAttribute("filter");

    fireEvent.click(fullColor);
    expect(fullColor).toHaveAttribute("aria-pressed", "true");
    expect(photo.querySelectorAll("image")).toHaveLength(1);
    expect(photo.querySelector("image")).not.toHaveAttribute("filter");
    // The holds stay outlined on the color photo.
    expect(photo.querySelectorAll(":scope > ellipse")).toHaveLength(2);

    fireEvent.click(highlight);
    expect(photo.querySelector("image")).toHaveAttribute("filter");
  });

  it("logs the member's ascent", async () => {
    renderPage();
    fireEvent.click(await screen.findByLabelText(t("ascentStatus.flash")));
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/routes/1/logs",
        expect.anything(),
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes/1/logs" && call?.method === "POST") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ status: "flash" });
  });

  it("offers a flash only before the member's first log", async () => {
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/routes/1" ? { ...route, myBestStatus: "attempt" } : fallback?.(path, schema, init),
    );
    renderPage();
    expect(await screen.findByLabelText(t("ascentStatus.flash"))).toBeDisabled();
    expect(screen.getByText(t("routeLog.flashOnlyFirst"))).toBeInTheDocument();
  });

  it("limits the climb day to between the set day and today", async () => {
    renderPage();
    const day = await screen.findByLabelText(t("routeLog.climbedOn"));
    expect(day).toHaveAttribute("min", "2026-12-17");
    fireEvent.change(day, { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: t("routeLog.submit") }));
    const range = { min: formatCalendarDate("2026-12-17"), max: formatCalendarDate(toIsoDate(new Date())) };
    expect(await screen.findByText(t("routeLog.error.climbedOnRange", range))).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([path, , init]) => path === "/routes/1/logs" && init?.method === "POST")).toBe(false);
  });

  it("links setters to the edit page instead of editing in place", async () => {
    renderPage();
    const edit = await screen.findByRole("link", { name: t("route.edit") });
    expect(edit).toHaveAttribute("href", "/routes/1/edit");
    expect(screen.queryByRole("button", { name: t("holdEditor.done") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("route.strip") })).not.toBeInTheDocument();
  });
});
