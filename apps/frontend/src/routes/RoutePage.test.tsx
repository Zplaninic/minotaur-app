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

const holdSaves = () => fetchMock.mock.calls.filter(([path]) => path === "/routes/1/holds");
const savedRoles = (call: (typeof fetchMock.mock.calls)[number] | undefined): string[] =>
  JSON.parse(String(call?.[2]?.body)).holds.map((h: { role: string }) => h.role);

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

  it("saves hold changes on its own, once, after a pause", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const hold = screen.getByRole("button", {
      name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }),
    });
    fireEvent.keyDown(hold, { key: "Enter" });
    expect(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.finish") }) }),
    ).toBeInTheDocument();

    const roles = screen.getByRole("group", { name: t("holdEditor.role") });
    fireEvent.click(within(roles).getByRole("button", { name: t("holdRole.start") }));
    expect(holdSaves()).toHaveLength(0);

    expect(await screen.findByText(t("holdEditor.saved"), undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(holdSaves()).toHaveLength(1);
    expect(holdSaves()[0]?.[2]).toMatchObject({ method: "PUT" });
    expect(savedRoles(holdSaves()[0])).toEqual(["start", "start"]);
  });

  it("saves at once on Done and closes the editor", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }),
      { key: "Enter" },
    );
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));

    expect(await screen.findByRole("button", { name: t("route.markHolds") })).toBeInTheDocument();
    expect(holdSaves()).toHaveLength(1);
    expect(savedRoles(holdSaves()[0])).toEqual(["start", "finish"]);
  });

  it("keeps the editor open with a retry when saving fails", async () => {
    let fail = true;
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/routes/1/holds" && fail) {
        fail = false;
        throw new ApiError("INTERNAL_ERROR", 500);
      }
      return fallback?.(path, schema, init);
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }),
      { key: "Delete" },
    );
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));

    const alert = await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: t("route.markHolds") })).not.toBeInTheDocument();
    fireEvent.click(within(alert).getByRole("button", { name: t("common.retry") }));
    expect(await screen.findByText(t("holdEditor.saved"))).toBeInTheDocument();
    expect(holdSaves()).toHaveLength(2);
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

  it("undoes changes with the Undo button and with Ctrl+Z", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const startLabel = t("holdEditor.holdLabel", { number: 1, role: t("holdRole.start") });
    const undo = screen.getByRole("button", { name: t("holdEditor.undo") });
    expect(undo).toBeDisabled();

    fireEvent.keyDown(screen.getByRole("button", { name: startLabel }), { key: "Delete" });
    expect(screen.queryByRole("button", { name: startLabel })).not.toBeInTheDocument();
    fireEvent.click(undo);
    expect(screen.getByRole("button", { name: startLabel })).toBeInTheDocument();
    expect(undo).toBeDisabled();

    fireEvent.keyDown(screen.getByRole("button", { name: startLabel }), { key: "Delete" });
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    expect(screen.getByRole("button", { name: startLabel })).toBeInTheDocument();
  });

  it("cycles a chosen hold's role when it is clicked again", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const hold = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) });
    const svg = hold.closest("svg");
    if (!svg) {
      throw new Error("hold editor photo missing");
    }
    svg.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 100 });
    svg.setPointerCapture = vi.fn();
    const click = (pointerId: number) => {
      fireEvent.pointerDown(hold, { clientX: 100, clientY: 50, pointerId });
      fireEvent.pointerUp(svg, { clientX: 100, clientY: 50, pointerId });
    };

    click(1);
    expect(hold).toHaveAccessibleName(t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }));
    click(2);
    expect(hold).toHaveAccessibleName(t("holdEditor.holdLabel", { number: 2, role: t("holdRole.finish") }));
    click(3);
    expect(hold).toHaveAccessibleName(t("holdEditor.holdLabel", { number: 2, role: t("holdRole.start") }));
  });

  it("lets go of the chosen hold with Escape", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    fireEvent.focus(screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }));
    expect(screen.getByRole("group", { name: t("holdEditor.role") })).toBeEnabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("group", { name: t("holdEditor.noneSelected") })).toBeDisabled();
  });

  it("moves a dragged hold by the pointer's travel, and Shift+click adds a hold on top of one", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    const hold = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) });
    const svg = hold.closest("svg");
    if (!svg) {
      throw new Error("hold editor photo missing");
    }
    svg.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 100 });
    svg.setPointerCapture = vi.fn();

    // Hold 2 is centered at (100, 50); grab it 4px right of center and move 10px.
    fireEvent.pointerDown(hold, { clientX: 104, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 110, clientY: 50, pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: 114, clientY: 50, pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: 114, clientY: 50, pointerId: 1 });

    fireEvent.pointerDown(hold, { clientX: 102, clientY: 50, pointerId: 2, shiftKey: true });
    expect(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 3, role: t("holdRole.hand") }) }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));
    await waitFor(() => expect(holdSaves()).toHaveLength(1));
    const saved = JSON.parse(String(holdSaves()[0]?.[2]?.body)).holds as { cx: number }[];
    expect(saved[1]?.cx).toBeCloseTo(0.55);
    expect(saved[2]?.cx).toBeCloseTo(0.51);
  });

  it("removes a hold with the Delete key", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("route.markHolds") }));
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 1, role: t("holdRole.start") }) }),
      { key: "Delete" },
    );
    expect(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 1, role: t("holdRole.hand") }) }),
    ).toBeInTheDocument();
    for (const role of ["start", "hand", "finish"] as const) {
      expect(
        screen.queryByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t(`holdRole.${role}`) }) }),
      ).not.toBeInTheDocument();
    }
  });
});
