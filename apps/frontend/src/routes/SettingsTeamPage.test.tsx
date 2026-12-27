import type { AddTeamMemberBody, MemberResponse, MeResponse, TeamMemberResponse } from "@repo/shared";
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

const PASSWORD = "a long enough password";

const ivaWithoutSurname: MemberResponse = {
  id: "4",
  orgId: "1",
  name: "Iva",
  surname: null,
  birthday: null,
  user: null,
  taxNumber: null,
  email: "iva@example.com",
  phone: null,
  guardians: [],
  isNew: false,
  createdAt: "2026-11-15T17:00:00.000Z",
};

let me: MeResponse;
let team: TeamMemberResponse[];
let requests: { method: string; path: string; body: unknown }[];
let conflictOn: string | undefined;

beforeEach(() => {
  me = admin;
  conflictOn = undefined;
  requests = [];
  team = [
    { id: "9", name: "Zvonimir", surname: "Admin", email: "admin@example.com", role: "admin" },
    { id: "3", name: "Ana", surname: "Trainer", email: "ana@example.com", role: "trainer" },
  ];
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
    if (`${method} ${path}` === conflictOn) {
      throw new ApiError("CONFLICT", 409);
    }
    if (path === "/team" && method === "GET") {
      return { items: team };
    }
    if (path === "/team" && method === "POST") {
      const added = body as AddTeamMemberBody;
      const member: TeamMemberResponse =
        added.kind === "new"
          ? { id: "20", name: added.name, surname: added.surname, email: added.email, role: added.role }
          : added.kind === "existing"
            ? { id: "21", name: "Iva", surname: "Horvat", email: "iva@example.com", role: added.role }
            : { id: added.userId, name: "Ana", surname: "Climber", email: "climber@example.com", role: added.role };
      team = [...team, member];
      return member;
    }
    if (path.startsWith("/members?")) {
      return { items: [ivaWithoutSurname], page: 1, pageSize: 100, total: 1 };
    }
    if (path === "/team/3" && method === "PATCH") {
      team = team.map((member) => (member.id === "3" ? { ...member, ...(body as { role: "admin" }) } : member));
      return team.find((member) => member.id === "3");
    }
    if (path === "/team/3" && method === "DELETE") {
      team = team.filter((member) => member.id !== "3");
      return undefined;
    }
    if (path === "/team/3/password" && method === "PUT") {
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

const rowOf = async (name: string) => (await screen.findByRole("rowheader", { name: new RegExp(name) })).closest("tr") as HTMLElement;

const field = (label: string) => screen.getByLabelText(new RegExp(`^${label.replace(/[()]/g, "\\$&")}`));

const manage = async (name: string) => {
  fireEvent.click(within(await rowOf(name)).getByRole("button", { name: t("team.manageLabel", { name }) }));
};

describe("SettingsTeamPage", () => {
  it("explains on your own row why only the password can change", async () => {
    renderAt("/settings/team");
    await manage("Zvonimir Admin");

    expect(screen.getByText(t("team.manage.selfNote"))).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("team.manage.roleSave") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("team.manage.removeButton") })).toBeNull();

    fireEvent.click(screen.getByRole("link", { name: t("team.manage.accountLink") }));
    expect(await screen.findByRole("heading", { name: t("account.title") })).toBeInTheDocument();
  });

  it("opens the team from /settings and lists who can log in", async () => {
    renderAt("/settings");

    const trainerRow = await rowOf("Ana Trainer");
    expect(within(trainerRow).getByText("ana@example.com")).toBeInTheDocument();
    expect(within(trainerRow).getByText(t("team.role.trainer"))).toBeInTheDocument();
    expect(within(await rowOf("Zvonimir Admin")).getByText(t("team.you"))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: t("settings.team") })).toHaveAttribute("aria-current", "page");
  });

  it("adds a new person as a trainer", async () => {
    renderAt("/settings/team");
    await rowOf("Ana Trainer");

    fireEvent.click(screen.getByRole("button", { name: t("team.add") }));
    fireEvent.click(screen.getByRole("button", { name: t("teamForm.submit") }));
    expect(await screen.findByText(t("teamForm.error.password"))).toBeInTheDocument();
    expect(requests).toEqual([]);

    fireEvent.change(field(t("memberForm.name")), { target: { value: "Marko" } });
    fireEvent.change(field(t("memberForm.surname")), { target: { value: "Kos" } });
    fireEvent.change(field(t("memberForm.email")), { target: { value: "Marko@example.com" } });
    fireEvent.change(field(t("teamForm.password", { min: 12 })), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: t("teamForm.submit") }));

    expect(await rowOf("Marko Kos")).toBeInTheDocument();
    expect(requests).toEqual([
      {
        method: "POST",
        path: "/team",
        body: { kind: "new", name: "Marko", surname: "Kos", email: "marko@example.com", role: "trainer", password: PASSWORD },
      },
    ]);
  });

  it("asks for an existing member's surname before giving them an account", async () => {
    renderAt("/settings/team");
    await rowOf("Ana Trainer");
    fireEvent.click(screen.getByRole("button", { name: t("team.add") }));
    fireEvent.click(screen.getByRole("radio", { name: t("teamForm.kindExisting") }));
    fireEvent.change(await screen.findByRole("combobox", { name: t("teamForm.member") }), { target: { value: "4" } });
    fireEvent.change(field(t("teamForm.password", { min: 12 })), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: t("teamForm.submit") }));

    expect(screen.getByText(t("teamForm.error.memberSurname"))).toBeInTheDocument();
    expect(requests).toEqual([]);
  });

  it("shows a taken email next to the email field", async () => {
    conflictOn = "POST /team";
    renderAt("/settings/team");
    await rowOf("Ana Trainer");

    fireEvent.click(screen.getByRole("button", { name: t("team.add") }));
    fireEvent.change(field(t("memberForm.name")), { target: { value: "Marko" } });
    fireEvent.change(field(t("memberForm.surname")), { target: { value: "Kos" } });
    fireEvent.change(field(t("memberForm.email")), { target: { value: "ana@example.com" } });
    fireEvent.change(field(t("teamForm.password", { min: 12 })), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: t("teamForm.submit") }));

    expect(await screen.findByText(t("teamForm.error.emailTaken"))).toBeInTheDocument();
  });

  it("changes a role and sets a password", async () => {
    renderAt("/settings/team");
    await manage("Ana Trainer");
    expect(screen.getByRole("dialog", { name: t("team.manageTitle", { name: "Ana Trainer" }) })).toBeInTheDocument();

    fireEvent.change(field(t("teamForm.password", { min: 12 })), { target: { value: PASSWORD } });
    fireEvent.click(screen.getByRole("button", { name: t("team.manage.passwordSave") }));
    expect(await screen.findByText(t("team.manage.passwordSet"))).toBeInTheDocument();

    fireEvent.change(field(t("teamForm.role")), { target: { value: "admin" } });
    fireEvent.click(screen.getByRole("button", { name: t("team.manage.roleSave") }));
    await waitFor(async () => expect(within(await rowOf("Ana Trainer")).getByText(t("team.role.admin"))).toBeInTheDocument());
    expect(requests).toEqual([
      { method: "PUT", path: "/team/3/password", body: { password: PASSWORD } },
      { method: "PATCH", path: "/team/3", body: { role: "admin" } },
    ]);
  });

  it("removes access after a confirmation, and explains a trainer who owns groups", async () => {
    conflictOn = "DELETE /team/3";
    renderAt("/settings/team");
    await manage("Ana Trainer");

    fireEvent.click(screen.getByRole("button", { name: t("team.manage.removeButton") }));
    expect(await screen.findByText(t("team.removeConfirmText"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("team.manage.removeButton") }));
    expect(await screen.findByText(t("team.error.ownsGroups"))).toBeInTheDocument();

    conflictOn = undefined;
    fireEvent.click(screen.getByRole("button", { name: t("team.manage.removeButton") }));
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: /Ana Trainer/ })).not.toBeInTheDocument());
  });

  it("lets the admin only set their own password", async () => {
    renderAt("/settings/team");
    await manage("Zvonimir Admin");

    expect(screen.getByRole("button", { name: t("team.manage.passwordSave") })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("team.manage.roleSave") })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("team.manage.removeButton") })).not.toBeInTheDocument();
  });

  it("gives a trainer no link and no access", async () => {
    me = { ...admin, role: "trainer" };
    renderAt("/settings/team");
    expect(await screen.findByText(t("auth.noAccess"))).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: t("nav.settings") })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([path]) => path.startsWith("/team"))).toBe(false);
  });
});
