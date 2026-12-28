import type { MeResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const trainer: MeResponse = {
  userId: "3",
  name: "Ana",
  surname: "Trainer",
  email: "ana@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};

const CURRENT = "my current password";
const NEW_PASSWORD = "a long enough password";

let requests: { method: string; path: string; body: unknown }[];
let wrongCurrent: boolean;

beforeEach(() => {
  requests = [];
  wrongCurrent = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    const method = init?.method ?? "GET";
    if (path === "/me" && method === "GET") {
      return trainer;
    }
    if (path === "/me/password" && method === "PUT") {
      requests.push({ method, path, body: JSON.parse(String(init?.body)) });
      if (wrongCurrent) {
        throw new ApiError("VALIDATION_ERROR", 400);
      }
      return undefined;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })} />
    </QueryClientProvider>,
  );

const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, "\\$&")}`));

const fillIn = (current: string, next: string, again: string) => {
  fireEvent.change(field(t("passwordForm.current")), { target: { value: current } });
  fireEvent.change(field(t("passwordForm.new", { min: 12 })), { target: { value: next } });
  fireEvent.change(field(t("passwordForm.again")), { target: { value: again } });
  fireEvent.click(screen.getByRole("button", { name: t("passwordForm.submit") }));
};

describe("AccountPage", () => {
  it("is linked from the navigation for a trainer", async () => {
    renderAt("/");
    fireEvent.click(await screen.findByRole("link", { name: t("nav.accountOf", { name: "Ana Trainer" }) }));
    expect(await screen.findByRole("heading", { name: t("account.title") })).toBeInTheDocument();
  });

  it("opens the menu with its button and closes it with Escape", async () => {
    renderAt("/account");
    const menu = await screen.findByRole("button", { name: t("nav.menu") });
    fireEvent.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: t("nav.members") })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("link", { name: t("nav.members") }), { key: "Escape" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(menu).toHaveFocus();
  });

  it("closes the menu with a tap beside it", async () => {
    renderAt("/account");
    const menu = await screen.findByRole("button", { name: t("nav.menu") });
    fireEvent.click(menu);
    fireEvent.click(screen.getByTestId("menu-backdrop"));
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("menu-backdrop")).not.toBeInTheDocument();
  });

  it("closes the menu when the focus moves on into the page", async () => {
    renderAt("/account");
    const menu = await screen.findByRole("button", { name: t("nav.menu") });
    await screen.findByRole("heading", { name: t("passwordForm.title") });
    fireEvent.click(menu);
    act(() => field(t("passwordForm.current")).focus());
    expect(menu).toHaveAttribute("aria-expanded", "false");
  });

  it("changes the password and sends only the current and new one", async () => {
    renderAt("/account");
    await screen.findByRole("heading", { name: t("passwordForm.title") });

    fillIn(CURRENT, NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText(t("passwordForm.done"))).toBeInTheDocument();
    expect(requests).toEqual([
      { method: "PUT", path: "/me/password", body: { currentPassword: CURRENT, newPassword: NEW_PASSWORD } },
    ]);
    expect(field(t("passwordForm.current"))).toHaveValue("");
  });

  it("shows field errors and sends nothing when the new passwords differ", async () => {
    renderAt("/account");
    await screen.findByRole("heading", { name: t("passwordForm.title") });

    fillIn("", "short", "other");

    expect(await screen.findByText(t("passwordForm.error.currentPassword"))).toBeInTheDocument();
    expect(screen.getByText(t("passwordForm.error.newPassword"))).toBeInTheDocument();
    expect(screen.getByText(t("passwordForm.error.mismatch"))).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it("shows a wrong current password next to its field", async () => {
    wrongCurrent = true;
    renderAt("/account");
    await screen.findByRole("heading", { name: t("passwordForm.title") });

    fillIn("not my password", NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText(t("passwordForm.error.wrongCurrent"))).toBeInTheDocument();
    expect(field(t("passwordForm.current"))).toHaveAttribute("aria-invalid", "true");
  });
});
