import type { ArchivedClimberResponse, ClimberResponse, MeResponse, MemberResponse } from "@repo/shared";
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
  name: "Zvonimir",
  surname: "Admin",
  email: "admin@example.com",
  role: "admin",
  org: { id: "1", name: "SPK Minotaur" },
};

const member = (id: string, name: string, surname: string): MemberResponse => ({
  id,
  orgId: "1",
  name,
  surname,
  birthday: "1990-03-12",
  user: null,
  taxNumber: null,
  email: null,
  phone: null,
  guardians: [],
  isNew: false,
  createdAt: "2026-11-15T17:00:00.000Z",
});

const iva = member("4", "Iva", "Horvat");
const ivaClimber: ClimberResponse = {
  id: "30",
  name: "Iva",
  surname: "Horvat",
  email: "iva@example.com",
  member: null,
  suggestedMembers: [{ id: "4", name: "Iva", surname: "Horvat" }],
  createdAt: "2026-12-20T18:00:00.000Z",
};

let me: MeResponse;
let climbers: ClimberResponse[];
let archivedClimbers: ArchivedClimberResponse[];
let joinCode: string;
let requests: { method: string; path: string; body: unknown }[];

beforeEach(() => {
  me = admin;
  climbers = [ivaClimber];
  archivedClimbers = [
    { id: "31", name: "Luka", surname: "Kos", email: "luka@example.com", archivedAt: "2026-12-21T18:00:00.000Z" },
  ];
  joinCode = "ABCD2345";
  requests = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    const method = init?.method ?? "GET";
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") {
      requests.push({ method, path, body });
    }
    if (path === "/me") {
      return me;
    }
    if (path === "/climbers") {
      return { items: climbers };
    }
    if (path === "/climbers/archived") {
      return { items: archivedClimbers };
    }
    if (path === "/climbers/31/erase" && method === "POST") {
      archivedClimbers = [];
      return undefined;
    }
    if (path.startsWith("/members?")) {
      return { items: [iva, member("5", "Leo", "Perić")], page: 1, pageSize: 100, total: 2 };
    }
    if (path === "/climbers/30/member" && method === "PUT") {
      climbers = climbers.map((climber) =>
        climber.id === "30" ? { ...climber, member: { id: "4", name: "Iva", surname: "Horvat" }, suggestedMembers: [] } : climber,
      );
      return climbers[0];
    }
    if (path === "/climbers/30" && method === "DELETE") {
      climbers = [];
      return undefined;
    }
    if (path === "/team" && method === "POST") {
      climbers = [];
      return { id: "30", name: "Iva", surname: "Horvat", email: "iva@example.com", role: "trainer" };
    }
    if (path === "/team") {
      return { items: [] };
    }
    if (path === "/org/join-code" && method === "POST") {
      joinCode = "NEWCODE9";
      return { joinCode };
    }
    if (path === "/org/join-code") {
      return { joinCode };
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

const rowOf = async (name: string) => (await screen.findByRole("rowheader", { name })).closest("tr") as HTMLElement;

const manage = async () => {
  fireEvent.click(within(await rowOf("Iva Horvat")).getByRole("button", { name: t("climbers.manageLabel", { name: "Iva Horvat" }) }));
  return screen.getByRole("dialog", { name: t("climbers.manageTitle", { name: "Iva Horvat" }) });
};

describe("SettingsClimbersPage", () => {
  it("marks a climber who may be a club member", async () => {
    renderAt("/settings/climbers");
    const row = await rowOf("Iva Horvat");
    expect(within(row).getByText("iva@example.com")).toBeInTheDocument();
    expect(within(row).getByText(t("climbers.suggested"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("settings.climbers") })).toHaveAttribute("aria-current", "page");
  });

  it("links the climber to the suggested member", async () => {
    renderAt("/settings/climbers");
    const dialog = await manage();
    // The suggestion comes from an email nobody checked.
    expect(within(dialog).getByText(t("climbers.unverifiedEmail", { email: "iva@example.com" }))).toBeInTheDocument();
    const select = await within(dialog).findByRole("combobox", { name: new RegExp(`^${t("climbers.link.member")}`) });
    expect(select).toHaveValue("4");
    fireEvent.click(within(dialog).getByRole("button", { name: t("climbers.link.save") }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toContainEqual({ method: "PUT", path: "/climbers/30/member", body: { memberId: "4" } });
    expect(within(await rowOf("Iva Horvat")).queryByText(t("climbers.suggested"))).not.toBeInTheDocument();
  });

  it("asks for the member's surname before linking them", async () => {
    climbers = [{ ...ivaClimber, suggestedMembers: [{ id: "4", name: "Iva", surname: null }] }];
    renderAt("/settings/climbers");
    const dialog = await manage();
    expect(await within(dialog).findByText(t("teamForm.error.memberSurname"))).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: t("climbers.link.save") })).toBeDisabled();
  });

  it("makes the climber a trainer", async () => {
    renderAt("/settings/climbers");
    const dialog = await manage();
    fireEvent.change(within(dialog).getByRole("combobox", { name: new RegExp(`^${t("teamForm.role")}`) }), {
      target: { value: "trainer" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: t("teamForm.submit") }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toContainEqual({ method: "POST", path: "/team", body: { kind: "climber", userId: "30", role: "trainer" } });
    expect(await screen.findByText(t("climbers.empty"))).toBeInTheDocument();
  });

  it("removes the account after asking", async () => {
    renderAt("/settings/climbers");
    const dialog = await manage();
    fireEvent.click(within(dialog).getByRole("button", { name: t("climbers.archive.button") }));
    const confirm = screen.getByRole("dialog", { name: t("climbers.archive.confirmTitle", { name: "Iva Horvat" }) });
    fireEvent.click(within(confirm).getByRole("button", { name: t("climbers.archive.button") }));

    expect(await screen.findByText(t("climbers.empty"))).toBeInTheDocument();
    expect(requests).toContainEqual({ method: "DELETE", path: "/climbers/30", body: undefined });
  });

  it("erases a removed climber's data after asking", async () => {
    renderAt("/settings/climbers");
    const label = t("archivedMembers.eraseLabel", { name: "Luka Kos" });
    fireEvent.click(await screen.findByRole("button", { name: label }));
    expect(requests).toEqual([]);
    const confirm = screen.getByRole("dialog", { name: t("archivedMembers.confirmTitle", { name: "Luka Kos" }) });
    fireEvent.click(within(confirm).getByRole("button", { name: t("archivedMembers.erase") }));

    expect(await screen.findByText(t("archivedClimbers.empty"))).toBeInTheDocument();
    expect(requests).toEqual([{ method: "POST", path: "/climbers/31/erase", body: undefined }]);
  });

  it("answers a trainer with no access", async () => {
    me = { ...admin, role: "trainer" };
    renderAt("/settings/climbers");
    expect(await screen.findByText(t("auth.noAccess"))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/climbers", expect.anything());
  });
});

describe("SettingsSignupPage", () => {
  it("shows the signup link and copies it", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderAt("/settings/signup");

    const link = `${window.location.origin}/signup?code=ABCD2345`;
    expect(await screen.findByDisplayValue(link)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("signupLink.copy") }));
    expect(await screen.findByText(t("signupLink.copied"))).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(link);
  });

  it("makes a new link after asking", async () => {
    renderAt("/settings/signup");
    await screen.findByDisplayValue(/ABCD2345/);
    fireEvent.click(screen.getByRole("button", { name: t("signupLink.reset") }));
    const confirm = screen.getByRole("dialog", { name: t("signupLink.resetConfirmTitle") });
    fireEvent.click(within(confirm).getByRole("button", { name: t("signupLink.reset") }));

    expect(await screen.findByDisplayValue(/NEWCODE9/)).toBeInTheDocument();
    expect(requests).toContainEqual({ method: "POST", path: "/org/join-code", body: undefined });
  });
});
