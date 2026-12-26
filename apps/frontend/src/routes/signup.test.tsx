import type { MeResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const climber: MeResponse = {
  userId: "30",
  name: "Ana",
  surname: "Horvat",
  email: "ana@example.com",
  role: "climber",
  org: { id: "1", name: "SPK Minotaur" },
};

const PASSWORD = "a long enough password";

let loggedIn: boolean;

beforeEach(() => {
  loggedIn = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      if (!loggedIn) {
        throw new ApiError("UNAUTHORIZED", 401);
      }
      return climber;
    }
    if (path === "/auth/signup") {
      const body = JSON.parse(String(init?.body)) as { joinCode: string };
      if (body.joinCode !== "ABCD2345") {
        throw new ApiError("SIGNUP_REFUSED", 400);
      }
      loggedIn = true;
      return { me: climber };
    }
    if (path === "/routes" || path.startsWith("/routes?")) {
      return { items: [] };
    }
    if (path === "/grade-bands" || path.startsWith("/routes/setters")) {
      return { items: [] };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderAt = (path: string) => {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, "\\$&")}`));

const fillAndSubmit = () => {
  fireEvent.change(field(t("signup.name")), { target: { value: "Ana" } });
  fireEvent.change(field(t("signup.surname")), { target: { value: "Horvat" } });
  fireEvent.change(field(t("signup.email")), { target: { value: "Ana@Example.com" } });
  fireEvent.change(field(t("signup.password", { min: 12 })), { target: { value: PASSWORD } });
  fireEvent.click(screen.getByRole("button", { name: t("signup.submit") }));
};

describe("signup", () => {
  it("creates a climber account and opens the routes, with only routes and account in the menu", async () => {
    const router = renderAt("/signup?code=abcd2345");
    expect(await screen.findByRole("heading", { name: t("signup.title") })).toBeInTheDocument();

    fillAndSubmit();

    expect(await screen.findByRole("heading", { name: t("routes.title") })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/routes");
    expect(fetchMock).toHaveBeenCalledWith(
      "/auth/signup",
      expect.anything(),
      expect.objectContaining({
        body: JSON.stringify({
          joinCode: "ABCD2345",
          name: "Ana",
          surname: "Horvat",
          email: "ana@example.com",
          password: PASSWORD,
          transport: "cookie",
        }),
      }),
    );
    const nav = screen.getByRole("navigation", { name: t("nav.label") });
    expect(screen.getByRole("link", { name: t("nav.routes") })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("nav.accountOf", { name: "Ana Horvat" }) })).toBeInTheDocument();
    for (const key of ["nav.members", "nav.groups", "nav.settings"] as const) {
      expect(nav).not.toHaveTextContent(t(key));
    }
  });

  it("shows field errors and sends nothing when the form is empty", async () => {
    renderAt("/signup?code=ABCD2345");
    fireEvent.click(await screen.findByRole("button", { name: t("signup.submit") }));

    expect(screen.getByText(t("signup.error.name"))).toBeInTheDocument();
    expect(screen.getByText(t("signup.error.email"))).toBeInTheDocument();
    expect(screen.getByText(t("signup.error.password", { min: 12 }))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/auth/signup", expect.anything(), expect.anything());
  });

  it("says when the server refuses the signup", async () => {
    renderAt("/signup?code=OLDCODE9");
    await screen.findByRole("heading", { name: t("signup.title") });
    fillAndSubmit();
    expect(await screen.findByRole("alert")).toHaveTextContent(t("error.SIGNUP_REFUSED"));
  });

  it("explains a link without a code and offers no form", async () => {
    renderAt("/signup");
    expect(await screen.findByText(t("signup.noCode"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("signup.submit") })).not.toBeInTheDocument();
  });

  it("sends a logged-in climber from the home page to the routes", async () => {
    loggedIn = true;
    const router = renderAt("/");
    expect(await screen.findByRole("heading", { name: t("routes.title") })).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe("/routes"));
  });
});
