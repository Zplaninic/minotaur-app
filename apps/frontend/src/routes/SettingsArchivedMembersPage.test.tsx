import type { ArchivedMemberResponse, MeResponse } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { formatPersonName } from "../lib/format";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const me = (role: MeResponse["role"]): MeResponse => ({
  userId: "9",
  name: "Test",
  surname: "User",
  email: "user@example.com",
  role,
  org: { id: "1", name: "SPK Minotaur" },
});

const archived = (id: string, name: string, extra: Partial<ArchivedMemberResponse> = {}): ArchivedMemberResponse => ({
  id,
  name,
  surname: "Horvat",
  archivedAt: "2026-12-20T18:00:00.000Z",
  owed: 0,
  hasAccount: false,
  ...extra,
});

let role: MeResponse["role"];
let members: ArchivedMemberResponse[];

beforeEach(() => {
  role = "admin";
  members = [archived("4", "Ana"), archived("5", "Jan", { owed: 4500 }), archived("6", "Leo", { hasAccount: true })];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me(role);
    }
    if (path === "/members/archived") {
      return { items: members };
    }
    if (path === "/members/4/erase" && init?.method === "POST") {
      members = members.filter((member) => member.id !== "4");
      return undefined;
    }
    throw new Error(`Unexpected request: ${path}`);
  });
});

const renderPage = () => {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/settings/archived-members"] }) });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
};

describe("SettingsArchivedMembersPage", () => {
  it("erases a member's data after a confirmation", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("archivedMembers.eraseLabel", { name: "Ana Horvat" }) }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(t("archivedMembers.confirmText"))).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: t("archivedMembers.erase") }));
    await vi.waitFor(() => expect(screen.queryByText("Ana Horvat")).not.toBeInTheDocument());
  });

  it("says why someone cannot be erased yet, without a button", async () => {
    renderPage();
    expect(await screen.findByText(t("archivedMembers.owes", { amount: "€45.00" }))).toBeInTheDocument();
    expect(screen.getByText(t("archivedMembers.hasAccount"))).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Erase the data of/ })).toHaveLength(1);
  });

  it("is closed to trainers", async () => {
    role = "trainer";
    renderPage();
    expect(await screen.findByText(t("auth.noAccess"))).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([path]) => path)).not.toContain("/members/archived");
  });

  it("names an erased person", () => {
    expect(formatPersonName({ name: "", surname: null })).toBe(t("person.erased"));
  });
});
