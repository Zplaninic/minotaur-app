import type { MeResponse, RouteResponse } from "@repo/shared";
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

const krompir: RouteResponse = {
  id: "1",
  name: "Prvi korak",
  grade: "6b",
  sector: { id: "3", name: "Kot" },
  holdColor: { id: "4", name: "Yellow", hex: "#ffd400" },
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: null,
  holdCount: 0,
  myBestStatus: "flash",
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
};

const spray: RouteResponse = { ...krompir, id: "2", name: null, grade: "7a", holdColor: null, myBestStatus: null };

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return trainer;
    }
    if (path === "/sectors") {
      return { items: [{ id: "3", name: "Kot", routeCount: 2, createdAt: krompir.createdAt, updatedAt: krompir.createdAt }] };
    }
    if (path === "/hold-colors") {
      return { items: [krompir.holdColor] };
    }
    if (path === "/routes/setters") {
      return { items: [krompir.setter] };
    }
    if (path === "/routes" && init?.method === "POST") {
      return { ...spray, id: "7" };
    }
    if (path.startsWith("/routes?") || path === "/routes") {
      return { items: path.includes("gradeFrom=7a") ? [spray] : [krompir, spray] };
    }
    if (path === "/routes/7") {
      return { ...spray, id: "7", holds: [] };
    }
    if (path === "/routes/7/logs") {
      return { items: [] };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter(createMemoryHistory({ initialEntries: ["/routes"] }))} />
    </QueryClientProvider>,
  );

describe("RoutesPage", () => {
  it("lists routes with their grade, sector and the member's own status", async () => {
    renderPage();
    const link = await screen.findByRole("link", { name: "Prvi korak" });
    expect(link).toHaveAttribute("href", "/routes/1");
    const card = link.closest("li") as HTMLElement;
    expect(within(card).getByText("6b")).toBeInTheDocument();
    expect(within(card).getByText("Yellow")).toBeInTheDocument();
    expect(within(card).getByText(t("routes.mine", { status: t("ascentStatus.flash") }))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("routes.unnamed", { grade: "7a", sector: "Kot" }) })).toBeInTheDocument();
  });

  it("filters by grade on the server and hides sent routes in the page", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Prvi korak" });

    fireEvent.click(screen.getByLabelText(t("routes.filter.hideSent")));
    expect(screen.queryByRole("link", { name: "Prvi korak" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(t("routes.filter.gradeFrom")), { target: { value: "7a" } });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes?gradeFrom=7a", expect.anything()),
    );
  });

  it("adds a route and opens it", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("routes.add") }));
    const dialog = screen.getByRole("dialog", { name: t("routeForm.title") });
    fireEvent.change(await within(dialog).findByLabelText(t("routeForm.sector")), { target: { value: "3" } });
    fireEvent.change(within(dialog).getByLabelText(t("routeForm.grade")), { target: { value: "7a" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("routeForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/routes",
        expect.anything(),
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes" && call?.method === "POST") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ sectorId: "3", grade: "7a", setterId: "9", holdColorId: null });
    expect(await screen.findByRole("link", { name: t("route.back") })).toBeInTheDocument();
  });

  it("shows field errors and sends nothing for an empty form", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("routes.add") }));
    const dialog = screen.getByRole("dialog", { name: t("routeForm.title") });
    fireEvent.click(await within(dialog).findByRole("button", { name: t("routeForm.submit") }));
    expect(within(dialog).getByText(t("routeForm.error.sector"))).toBeInTheDocument();
    expect(within(dialog).getByText(t("routeForm.error.grade"))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/routes", expect.anything(), expect.objectContaining({ method: "POST" }));
  });
});
