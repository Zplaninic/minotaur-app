import type { GradeBandResponse, MeResponse } from "@repo/shared";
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

const admin: MeResponse = {
  userId: "9",
  name: "Iva",
  surname: "Admin",
  email: "iva@example.com",
  role: "admin",
  org: { id: "1", name: "SPK Minotaur" },
};

const blue: GradeBandResponse = { id: "3", name: "Blue", hex: "#1e88e5", gradeFrom: "6a", gradeTo: "6b" };

let me: MeResponse = admin;

beforeEach(() => {
  me = admin;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (path === "/grade-bands" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { gradeFrom: string };
      if (body.gradeFrom === "6b") {
        throw new ApiError("GRADE_BAND_OVERLAP", 409);
      }
      return { ...blue, id: "4", ...body };
    }
    if (path === "/grade-bands") {
      return { items: [blue] };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = (router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/settings/grade-colors"] }) })) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

const fillForm = (band: { name: string; gradeFrom: string; gradeTo: string }) => {
  fireEvent.change(screen.getByLabelText(t("gradeBandForm.name")), { target: { value: band.name } });
  fireEvent.change(screen.getByLabelText(t("gradeBandForm.gradeFrom")), { target: { value: band.gradeFrom } });
  fireEvent.change(screen.getByLabelText(t("gradeBandForm.gradeTo")), { target: { value: band.gradeTo } });
  fireEvent.click(screen.getByRole("button", { name: t("gradeBandForm.add") }));
};

const postedBands = () =>
  fetchMock.mock.calls.filter(([path, , init]) => path === "/grade-bands" && init?.method === "POST");

describe("SettingsGradeColorsPage", () => {
  it("lists the grade colors with their ranges and adds one", async () => {
    renderPage();
    const item = (await screen.findByRole("button", { name: t("routeSetup.editBandLabel", { name: "Blue" }) })).closest("li");
    expect(within(item as HTMLElement).getByText("6a–6b")).toBeInTheDocument();

    fillForm({ name: "Yellow", gradeFrom: "6b+", gradeTo: "6c" });
    await waitFor(() => expect(postedBands()).toHaveLength(1));
    expect(JSON.parse(String(postedBands()[0]?.[2]?.body))).toEqual({
      name: "Yellow",
      hex: "#000000",
      gradeFrom: "6b+",
      gradeTo: "6c",
    });
  });

  it("names a range that ends below its start and sends nothing", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("routeSetup.editBandLabel", { name: "Blue" }) });
    fillForm({ name: "Yellow", gradeFrom: "6c", gradeTo: "6b+" });
    expect(await screen.findByText(t("gradeBandForm.error.gradeTo"))).toBeInTheDocument();
    expect(postedBands()).toHaveLength(0);
  });

  it("is a settings section and opens from its old address", async () => {
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/routes/setup"] }) });
    renderPage(router);
    expect(await screen.findByRole("link", { name: t("settings.gradeColors") })).toHaveAttribute("aria-current", "page");
    expect(router.state.location.pathname).toBe("/settings/grade-colors");
  });

  it("tells a trainer only admins set up grade colors", async () => {
    me = { ...admin, role: "trainer" };
    renderPage();
    expect(await screen.findByText(t("auth.noAccess"))).toBeInTheDocument();
  });

  it("explains a range that overlaps another color", async () => {
    renderPage();
    await screen.findByRole("button", { name: t("routeSetup.editBandLabel", { name: "Blue" }) });
    fillForm({ name: "Yellow", gradeFrom: "6b", gradeTo: "6c" });
    expect(await screen.findByText(t("error.GRADE_BAND_OVERLAP"))).toBeInTheDocument();
  });
});
