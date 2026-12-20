import type { MeResponse, RouteDetailResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const trainer: MeResponse = {
  memberId: "9",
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
  sector: { id: "3", name: "Kot" },
  holdColor: null,
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: { version: "abc.jpg", width: 1200, height: 1600 },
  holdCount: 2,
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
  member: { id: "2", name: "Petra", surname: "Kovač" },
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
      return { ...otherLog, id: "6", member: route.setter, status: "flash" };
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
    expect(await screen.findByText("Petra Kovač")).toBeInTheDocument();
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

  it("lets a setter change a hold's role with the keyboard and save", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const hold = screen.getByRole("button", {
      name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }),
    });
    fireEvent.keyDown(hold, { key: "Enter" });
    expect(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.finish") }) }),
    ).toBeInTheDocument();

    const roles = screen.getByRole("group", { name: t("holdEditor.role", { number: 2 }) });
    fireEvent.click(within(roles).getByRole("button", { name: t("holdRole.start") }));
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.save") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes/1/holds", expect.anything(), expect.objectContaining({ method: "PUT" })),
    );
    const [, , init] = fetchMock.mock.calls.find(([path]) => path === "/routes/1/holds") ?? [];
    expect(JSON.parse(String(init?.body)).holds.map((h: { role: string }) => h.role)).toEqual(["start", "start"]);
  });

  it("focuses a hold added by a click, so the keyboard acts on it", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const first = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 1, role: t("holdRole.start") }) });
    const svg = first.closest("svg");
    if (!svg) {
      throw new Error("hold editor photo missing");
    }
    svg.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 100 });
    fireEvent.pointerDown(svg, { clientX: 100, clientY: 50, pointerId: 1 });

    const added = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 3, role: t("holdRole.hand") }) });
    expect(added).toHaveFocus();
    fireEvent.keyDown(added, { key: "Enter" });
    expect(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 3, role: t("holdRole.finish") }) }),
    ).toBeInTheDocument();
  });

  it("removes a hold with the Delete key", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 1, role: t("holdRole.start") }) }),
      { key: "Delete" },
    );
    expect(screen.getByText(t("holdEditor.count", { count: 1, max: 100 }))).toBeInTheDocument();
  });
});
