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
  gradeBand: null,
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: { version: "abc.jpg", width: 1200, height: 1600 },
  holdCount: 2,
  sendCount: 0,
  setupProblems: ["noFinish"],
  myBestStatus: null,
  communityGrade: null,
  gradeVotes: 0,
  averageRating: null,
  ratingCount: 0,
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
  logCounts: { flash: 0, redpoint: 0 },
  holds: [
    { role: "start", cx: 0.4, cy: 0.9, rx: 0.03, ry: 0.02 },
    { role: "hand", cx: 0.5, cy: 0.5, rx: 0.03, ry: 0.02 },
  ],
};

const otherLog = {
  id: "5",
  member: { id: "2", name: "Petra", surname: "Kovač" },
  status: "redpoint" as const,
  climbedOn: "2026-12-18",
  createdAt: "2026-12-18T10:00:00.000Z",
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return trainer;
    }
    if (path === "/routes/1/logs" && init?.method === "POST") {
      return { ...otherLog, id: "6", member: route.setter, status: "flash" };
    }
    if (path === "/routes/1/logs") {
      return { items: [otherLog] };
    }
    if (path === "/grade-bands") {
      return { items: [] };
    }
    if (path === "/routes/setters") {
      return { items: [route.setter] };
    }
    if (path === "/routes/1") {
      return route;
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
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: ["/routes/1/edit"] }) })} />
    </QueryClientProvider>,
  );

const holdSaves = () => fetchMock.mock.calls.filter(([path]) => path === "/routes/1/holds");
const savedRoles = (call: (typeof fetchMock.mock.calls)[number] | undefined): string[] =>
  JSON.parse(String(call?.[2]?.body)).holds.map((h: { role: string }) => h.role);

describe("RouteEditPage", () => {
  it("keeps Done disabled until the route has a start and a finish", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    const done = screen.getByRole("button", { name: t("holdEditor.done") });
    expect(done).toBeDisabled();
    expect(done).toHaveAccessibleDescription(t("routeSetup.problem.noFinish"));

    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }),
      { key: "Enter" },
    );
    expect(done).toBeEnabled();
    expect(screen.queryByRole("list", { name: t("route.setupProblems") })).not.toBeInTheDocument();
  });

  it("saves hold changes on its own, once, after a pause", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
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

  it("saves at once on Done and goes back to the route", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }),
      { key: "Enter" },
    );
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));

    expect(await screen.findByRole("link", { name: t("route.edit") })).toBeInTheDocument();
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
    await screen.findByRole("button", { name: t("holdEditor.done") });
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }),
      { key: "Enter" },
    );
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));

    const alert = await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: t("holdEditor.done") })).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole("button", { name: t("common.retry") }));
    expect(await screen.findByText(t("holdEditor.saved"))).toBeInTheDocument();
    expect(holdSaves()).toHaveLength(2);
  });

  it("focuses a hold added by a click, so the keyboard acts on it", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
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
    await screen.findByRole("button", { name: t("holdEditor.done") });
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
    await screen.findByRole("button", { name: t("holdEditor.done") });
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
    await screen.findByRole("button", { name: t("holdEditor.done") });
    fireEvent.focus(screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }));
    expect(screen.getByRole("group", { name: t("holdEditor.role") })).toBeEnabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("group", { name: t("holdEditor.noneSelected") })).toBeDisabled();
  });

  it("confirms the chosen hold without closing the editor", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    const confirm = screen.getByRole("button", { name: t("holdEditor.confirm") });
    expect(confirm).toBeDisabled();
    fireEvent.focus(screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }));
    fireEvent.click(confirm);
    expect(screen.getByRole("group", { name: t("holdEditor.noneSelected") })).toBeDisabled();
    expect(confirm).toBeDisabled();
    expect(screen.getByRole("button", { name: t("holdEditor.done") })).toBeInTheDocument();
  });

  it("moves a dragged hold by the pointer's travel, and Shift+click adds a hold on top of one", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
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
    fireEvent.keyDown(
      screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 3, role: t("holdRole.hand") }) }),
      { key: "Enter" },
    );

    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));
    await waitFor(() => expect(holdSaves()).toHaveLength(1));
    const saved = JSON.parse(String(holdSaves()[0]?.[2]?.body)).holds as { cx: number }[];
    expect(saved[1]?.cx).toBeCloseTo(0.55);
    expect(saved[2]?.cx).toBeCloseTo(0.51);
  });

  it("by touch: a swipe changes nothing, a tap adds or chooses, and only the chosen hold can be dragged", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    const hold = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) });
    const svg = hold.closest("svg");
    if (!svg) {
      throw new Error("hold editor photo missing");
    }
    svg.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 400, height: 500 });
    svg.setPointerCapture = vi.fn();
    const finger = { pointerId: 1, pointerType: "touch", isPrimary: true };
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(svg, { ...finger, clientX: from, clientY: 250 });
      fireEvent.pointerMove(svg, { ...finger, clientX: to, clientY: 250 });
      fireEvent.pointerUp(svg, { ...finger, clientX: to, clientY: 250 });
    };
    const third = () => screen.queryByRole("button", { name: t("holdEditor.holdLabel", { number: 3, role: t("holdRole.hand") }) });

    // Across the wall, and starting on a hold that is not chosen.
    swipe(60, 100);
    swipe(200, 240);
    expect(third()).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: t("holdEditor.noneSelected") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("holdEditor.undo") })).toBeDisabled();

    // Hold 2 is centered at (200, 250). A near miss still chooses it.
    swipe(212, 212);
    expect(hold).toHaveAttribute("aria-pressed", "true");
    swipe(200, 240);

    swipe(60, 60);
    expect(third()).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("holdRole.finish") }));
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.done") }));
    await waitFor(() => expect(holdSaves()).toHaveLength(1));
    const saved = JSON.parse(String(holdSaves()[0]?.[2]?.body)).holds as { cx: number }[];
    expect(saved[1]?.cx).toBeCloseTo(0.6);
    expect(saved[2]?.cx).toBeCloseTo(0.15);
  });

  it("on a phone keeps every control in one bar, the hold's buttons waiting for a hold", async () => {
    document.documentElement.style.setProperty("--breakpoint-narrow", "48rem");
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      renderPage();
      const roles = await screen.findByRole("group", { name: t("holdEditor.noneSelected") });
      expect(screen.getByRole("group", { name: t("holdEditor.zoom") })).toBeInTheDocument();
      const bar = within(roles.parentElement as HTMLElement);
      for (const name of ["smaller", "bigger", "remove", "undo", "done"] as const) {
        expect(bar.getByRole("button", { name: t(`holdEditor.${name}`) })).toBeInTheDocument();
      }
      const start = bar.getByRole("button", { name: t("holdRole.start") });
      const bigger = bar.getByRole("button", { name: t("holdEditor.bigger") });
      expect(start).toBeDisabled();
      expect(bigger).toBeDisabled();
      fireEvent.focus(screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) }));
      expect(start).toBeEnabled();
      const hold = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) });
      const before = Number(hold.getAttribute("rx"));
      fireEvent.click(bigger);
      expect(Number(hold.getAttribute("rx"))).toBeGreaterThan(before);
    } finally {
      document.documentElement.style.removeProperty("--breakpoint-narrow");
      vi.unstubAllGlobals();
    }
  });

  it("makes the chosen hold bigger and smaller with buttons", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    const hold = screen.getByRole("button", { name: t("holdEditor.holdLabel", { number: 2, role: t("holdRole.hand") }) });
    fireEvent.focus(hold);
    const before = Number(hold.getAttribute("rx"));
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.bigger") }));
    expect(Number(hold.getAttribute("rx"))).toBeGreaterThan(before);
    fireEvent.click(screen.getByRole("button", { name: t("holdEditor.smaller") }));
    expect(Number(hold.getAttribute("rx"))).toBeCloseTo(before);
  });

  it("opens the camera from Take photo, after confirming that the holds go", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
    const camera = document.querySelector<HTMLInputElement>('input[capture="environment"]');
    if (!camera) {
      throw new Error("camera input missing");
    }
    const open = vi.spyOn(camera, "click");
    fireEvent.click(screen.getByRole("button", { name: t("routePhoto.take") }));
    expect(open).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: t("routePhoto.replaceTitle") });
    fireEvent.click(within(dialog).getByRole("button", { name: t("routePhoto.take") }));
    expect(open).toHaveBeenCalledOnce();
  });

  it("removes a hold with the Delete key", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("holdEditor.done") });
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

  it("puts a stripped route back on the wall", async () => {
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/routes/1") {
        return { ...route, strippedAt: "2026-12-20T10:00:00.000Z" };
      }
      if (path === "/routes/1/unstrip") {
        return route;
      }
      return fallback?.(path, schema, init);
    });
    renderPage();
    expect(screen.queryByRole("button", { name: t("route.strip") })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: t("route.unstrip") }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes/1/unstrip", expect.anything(), expect.objectContaining({ method: "POST" })),
    );
  });

  it("refuses a set day after today", async () => {
    renderPage();
    const details = await screen.findByRole("region", { name: t("routeEdit.details") });
    fireEvent.change(await within(details).findByLabelText(t("routeForm.setOn")), { target: { value: "2999-01-01" } });
    fireEvent.click(within(details).getByRole("button", { name: t("routeForm.submit") }));
    expect(await within(details).findByText(t("routeForm.error.setOnFuture"))).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([path, , init]) => path === "/routes/1" && init?.method === "PUT")).toBe(false);
  });

  it("saves the details and goes back to the route", async () => {
    renderPage();
    const details = await screen.findByRole("region", { name: t("routeEdit.details") });
    fireEvent.change(await within(details).findByLabelText(t("routeForm.grade")), { target: { value: "6c" } });
    fireEvent.click(within(details).getByRole("button", { name: t("routeForm.submit") }));
    expect(await screen.findByRole("link", { name: t("route.edit") })).toBeInTheDocument();
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes/1" && call?.method === "PUT") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ grade: "6c" });
  });
});
