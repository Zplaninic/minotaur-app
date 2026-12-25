import type { MeResponse, RouteResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, waitForElementToBeRemoved, within } from "@testing-library/react";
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
  holdColor: { id: "4", name: "Yellow", hex: "#ffd400" },
  setter: { id: "9", name: "Iva", surname: "Trainer" },
  setOn: "2026-12-17",
  strippedAt: null,
  photo: null,
  holdCount: 0,
  sendCount: 3,
  setupProblems: [],
  myBestStatus: "flash",
  createdAt: "2026-12-17T10:00:00.000Z",
  updatedAt: "2026-12-17T10:00:00.000Z",
};

const spray: RouteResponse = {
  ...krompir,
  id: "2",
  name: null,
  grade: "7a",
  holdColor: null,
  setupProblems: ["noPhoto"],
  myBestStatus: null,
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return trainer;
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
    if (path === "/routes/1") {
      return { ...krompir, holds: [] };
    }
    if (path === "/routes/1/logs") {
      return { items: [] };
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

const renderPage = (entry = "/routes") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter(createMemoryHistory({ initialEntries: [entry] }))} />
    </QueryClientProvider>,
  );

const listCalls = () => fetchMock.mock.calls.map(([path]) => path).filter((path) => path.startsWith("/routes?"));

describe("RoutesPage", () => {
  it("lists routes with their grade, color and the member's own status", async () => {
    renderPage();
    const link = await screen.findByRole("link", { name: "Prvi korak" });
    expect(link).toHaveAttribute("href", "/routes/1");
    const card = link.closest("li") as HTMLElement;
    expect(within(card).getByText("6b")).toBeInTheDocument();
    expect(within(card).getByText("Yellow")).toBeInTheDocument();
    expect(within(card).getByText(t("routes.mine", { status: t("ascentStatus.flash") }))).toBeInTheDocument();
    expect(within(card).queryByText(t("routes.incomplete"))).not.toBeInTheDocument();
    expect(within(card).getByText(t("routes.sendCount", { count: "3" }))).toBeInTheDocument();
    expect(screen.getByText(t("routes.count", { count: "2" }))).toBeInTheDocument();
    const sprayCard = screen.getByRole("link", { name: t("routes.unnamed", { grade: "7a" }) }).closest("li") as HTMLElement;
    expect(within(sprayCard).getByText(t("routes.incomplete"))).toBeInTheDocument();
  });

  it("filters by grade on the server and hides sent routes in the page", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Prvi korak" });

    fireEvent.click(screen.getByLabelText(t("routes.filter.hideSent")));
    await waitForElementToBeRemoved(() => screen.queryByRole("link", { name: "Prvi korak" }));

    fireEvent.change(screen.getByLabelText(t("routes.filter.gradeFrom")), { target: { value: "7a" } });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/routes?gradeFrom=7a", expect.anything()),
    );
  });

  it("keeps the filters and sort in the address", async () => {
    renderPage("/routes?gradeFrom=%226a%22&sort=%22gradeDesc%22");
    await screen.findByRole("link", { name: "Prvi korak" });
    expect(listCalls()).toContain("/routes?gradeFrom=6a&sort=gradeDesc");
    expect(screen.getByLabelText(t("routes.filter.gradeFrom"))).toHaveValue("6a");
    expect(screen.getByLabelText(t("routes.sort"))).toHaveValue("gradeDesc");
  });

  it("moves the other end of the grade range instead of crossing it", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Prvi korak" });
    fireEvent.change(screen.getByLabelText(t("routes.filter.gradeTo")), { target: { value: "5c" } });
    await waitFor(() => expect(screen.getByLabelText(t("routes.filter.gradeTo"))).toHaveValue("5c"));
    fireEvent.change(screen.getByLabelText(t("routes.filter.gradeFrom")), { target: { value: "6b" } });
    await waitFor(() => expect(screen.getByLabelText(t("routes.filter.gradeTo"))).toHaveValue("6b"));
    expect(listCalls()).toContain("/routes?gradeFrom=6b&gradeTo=6b");
  });

  it("switches to stripped routes with a tab", async () => {
    renderPage();
    await screen.findByRole("link", { name: "Prvi korak" });
    const stripped = screen.getByRole("button", { name: t("routes.stripped") });
    fireEvent.click(stripped);
    await waitFor(() => expect(listCalls()).toContain("/routes?stripped=true"));
    expect(stripped).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: t("routes.onWall") })).toHaveAttribute("aria-pressed", "false");
  });

  it("goes back to the same filters from a route", async () => {
    renderPage("/routes?gradeFrom=%226a%22");
    fireEvent.click(await screen.findByRole("link", { name: "Prvi korak" }));
    fireEvent.click(await screen.findByRole("link", { name: t("route.back") }));
    await screen.findByRole("link", { name: "Prvi korak" });
    expect(screen.getByLabelText(t("routes.filter.gradeFrom"))).toHaveValue("6a");
  });

  it("adds a route and opens its edit page", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("routes.add") }));
    const dialog = screen.getByRole("dialog", { name: t("routeForm.title") });
    fireEvent.change(await within(dialog).findByLabelText(t("routeForm.grade")), { target: { value: "7a" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("routeForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/routes",
        expect.anything(),
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/routes" && call?.method === "POST") ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ grade: "7a", setterId: "9", holdColorId: null });
    expect(await screen.findByRole("link", { name: t("routeEdit.back") })).toBeInTheDocument();
    expect(screen.getByText(t("routeEdit.noPhoto"))).toBeInTheDocument();
  });

  it("shows field errors and sends nothing for an empty form", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("routes.add") }));
    const dialog = screen.getByRole("dialog", { name: t("routeForm.title") });
    fireEvent.click(await within(dialog).findByRole("button", { name: t("routeForm.submit") }));
    expect(within(dialog).getByText(t("routeForm.error.grade"))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/routes", expect.anything(), expect.objectContaining({ method: "POST" }));
  });
});
