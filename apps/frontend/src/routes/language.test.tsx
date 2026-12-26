import type { MeResponse } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApiError } from "@repo/shared/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { en } from "../lib/locales/en";
import { hr } from "../lib/locales/hr";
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

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  fetchMock.mockReset();
});

describe("language", () => {
  it("leaves the login page to the browser's language, with no switch", async () => {
    fetchMock.mockImplementation(async () => {
      throw new ApiError("UNAUTHORIZED", 401);
    });
    renderAt("/login");
    expect(await screen.findByRole("heading", { name: en["login.title"] })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: hr["language.hr"] })).not.toBeInTheDocument();
  });

  it("switches to Croatian and back on the account page, and remembers the choice", async () => {
    fetchMock.mockImplementation(async (path) => {
      if (path === "/me") {
        return trainer;
      }
      throw new ApiError("NOT_FOUND", 404);
    });
    renderAt("/account");

    expect(await screen.findByRole("heading", { name: en["account.title"] })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en["language.en"] })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: hr["language.hr"] }));

    expect(await screen.findByRole("heading", { name: hr["account.title"] })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: hr["language.hr"] })).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.lang).toBe("hr");
    expect(localStorage.getItem("minotaur.language")).toBe("hr");

    fireEvent.click(screen.getByRole("button", { name: en["language.en"] }));

    expect(await screen.findByRole("heading", { name: en["account.title"] })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });
});
