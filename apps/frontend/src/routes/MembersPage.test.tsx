import type { MemberResponse } from "@repo/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@repo/shared/client";
import { api } from "../api/client";
import { downloadCsv } from "../lib/downloadCsv";
import { translate as t } from "../lib/messages";
import { SEARCH_DEBOUNCE_MS } from "../lib/useSearchInput";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));
vi.mock("../lib/downloadCsv", () => ({ downloadCsv: vi.fn() }));

const fetchMock = vi.mocked(api.fetch);
const downloadMock = vi.mocked(downloadCsv);

const ana: MemberResponse = {
  id: "1",
  orgId: "1",
  name: "Ana",
  surname: "Horvat",
  birthday: "2014-03-12",
  user: null,
  taxNumber: null,
  email: null,
  phone: null,
  guardians: [{ id: "1", name: "Iva", surname: "Horvat", email: null, phone: "+385 91 123 4567" }],
  isNew: false,
  createdAt: "2026-11-15T17:00:00.000Z",
};

const marko: MemberResponse = { ...ana, id: "2", name: "Marko", surname: "Babić", birthday: "1990-05-01", guardians: [] };

let members: MemberResponse[];

beforeEach(() => {
  members = [ana];
  fetchMock.mockReset();
  downloadMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return {
        userId: "9",
        name: "Zvonimir",
        surname: "Admin",
        email: "admin@example.com",
        role: "admin",
        org: { id: "1", name: "SPK Minotaur" },
      };
    }
    if (path === "/guardians") {
      return {
        items: ana.guardians.map((guardian) => ({
          ...guardian,
          members: [
            { id: "1", name: "Ana", surname: "Horvat" },
            { id: "5", name: "Luka", surname: "Horvat" },
          ],
        })),
      };
    }
    if (path === "/members" && init?.method === "POST") {
      members = [marko, ...members];
      return marko;
    }
    if (path === "/members/1" && init?.method === "PUT") {
      const edited = { ...ana, ...JSON.parse(String(init.body)) };
      members = members.map((member) => (member.id === "1" ? { ...edited, guardians: ana.guardians } : member));
      return members[0];
    }
    if (path === "/members/1" && init?.method === "DELETE") {
      members = members.filter((member) => member.id !== "1");
      return undefined;
    }
    if (path === "/members/2" && init?.method === "DELETE") {
      throw new ApiError("CONFLICT", 409);
    }
    if (path === "/members/2" && init?.method === "PUT") {
      throw new ApiError("EMAIL_TAKEN", 409);
    }
    if (path === "/groups") {
      return {
        items: [
          {
            id: "1",
            owner: { id: "2", name: "Petra", surname: "Kovač" },
            days: ["monday"],
            from: "17:00",
            to: "18:30",
            ageFrom: null,
            ageTo: null,
            maxMembers: null,
            memberCount: 1,
            createdAt: "2026-11-15T17:00:00.000Z",
            updatedAt: "2026-11-15T17:00:00.000Z",
          },
        ],
      };
    }
    if (path === "/groups/1/members") {
      return { items: [ana] };
    }
    if (path.startsWith("/members?")) {
      const params = new URLSearchParams(path.split("?")[1]);
      const page = Number(params.get("page"));
      // Ana is the only one with an unpaid past month.
      const unpaid = params.get("unpaid") === "true" ? members.filter((member) => member.id === ana.id) : members;
      const search = params.get("search")?.toLowerCase();
      const listed = search
        ? unpaid.filter((member) => `${member.name} ${member.surname} ${member.email ?? ""}`.toLowerCase().includes(search))
        : unpaid;
      return { items: listed.slice((page - 1) * 20, page * 20), page, pageSize: 20, total: listed.length };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = (address = "/members") => {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [address] }) });
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
};

const manyMarkos = () =>
  Array.from({ length: 45 }, (_, index) => ({ ...marko, id: `m${index}`, name: `Marko${index}` }));

const openDialog = async () => {
  fireEvent.click(await screen.findByRole("button", { name: t("members.add") }));
  const dialog = screen.getByRole("dialog", { name: t("memberForm.title") });
  await within(dialog).findByLabelText(t("memberForm.name"));
  return dialog;
};

const fill = (dialog: HTMLElement, label: string, value: string) =>
  fireEvent.change(within(dialog).getByLabelText(label), { target: { value } });

describe("MembersPage", () => {
  it("lists members with their guardians", async () => {
    renderPage();
    const row = (await screen.findByRole("rowheader", { name: "Ana Horvat" })).closest("tr");
    expect(row).not.toBeNull();
    expect(within(row as HTMLElement).getByText("Iva Horvat")).toBeInTheDocument();
    expect(within(row as HTMLElement).queryByText(t("members.trainerLabel"))).not.toBeInTheDocument();
  });

  it("shows each guardian's email under their name", async () => {
    members = [{ ...ana, guardians: [{ id: "1", name: "Iva", surname: "Horvat", email: "iva@example.com", phone: null }] }];
    renderPage();
    const row = (await screen.findByRole("rowheader", { name: "Ana Horvat" })).closest("tr");
    expect(within(row as HTMLElement).getByText("iva@example.com")).toBeInTheDocument();
  });

  it("edits a member", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.editLabel", { name: "Ana Horvat" }) }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    const memberFields = within(within(dialog).getByRole("group", { name: t("memberForm.member") }));
    const name = memberFields.getByLabelText(t("memberForm.name"));
    expect(name).toHaveValue("Ana");

    // The linked guardian's details are there to edit, with who else they show for.
    const guardian = within(within(dialog).getByRole("group", { name: t("memberForm.guardianNumber", { number: 1 }) }));
    expect(guardian.getByLabelText(t("memberForm.name"))).toHaveValue("Iva");
    expect(await guardian.findByText(t("memberForm.guardianShared", { names: "Luka Horvat" }))).toBeInTheDocument();
    const guardianEmail = guardian.getByLabelText(new RegExp(`^${t("memberForm.email")}`));

    fireEvent.change(name, { target: { value: "Anamarija" } });
    fireEvent.change(guardianEmail, { target: { value: "iva@" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.saveChanges") }));
    expect(await guardian.findByText(t("memberForm.error.email"))).toBeInTheDocument();

    fireEvent.change(guardianEmail, { target: { value: "Iva@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.saveChanges") }));

    expect(await screen.findByRole("rowheader", { name: "Anamarija Horvat" })).toBeInTheDocument();
    const [, , init] = fetchMock.mock.calls.find(([path, , call]) => path === "/members/1" && call?.method === "PUT") ?? [];
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "Anamarija",
      surname: "Horvat",
      birthday: "2014-03-12",
      guardians: [
        {
          kind: "existing",
          guardianId: "1",
          details: { name: "Iva", surname: "Horvat", email: "iva@example.com", phone: "+385 91 123 4567" },
        },
      ],
    });
  });

  it("removes a guardian from the form only after confirming", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.editLabel", { name: "Ana Horvat" }) }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    const remove = await within(dialog).findByRole("button", { name: t("memberForm.guardianRemove", { number: 1 }) });

    fireEvent.click(remove);
    const confirm = screen.getByRole("dialog", { name: t("memberForm.guardianRemoveConfirmTitle", { number: 1 }) });
    fireEvent.click(within(confirm).getByRole("button", { name: t("common.cancel") }));
    expect(within(dialog).getByRole("group", { name: t("memberForm.guardianNumber", { number: 1 }) })).toBeInTheDocument();

    fireEvent.click(remove);
    fireEvent.click(
      within(screen.getByRole("dialog", { name: t("memberForm.guardianRemoveConfirmTitle", { number: 1 }) })).getByRole(
        "button",
        { name: t("common.remove") },
      ),
    );
    await waitFor(() =>
      expect(
        within(dialog).queryByRole("group", { name: t("memberForm.guardianNumber", { number: 1 }) }),
      ).not.toBeInTheDocument(),
    );
  });

  it("filters to members with unpaid past months", async () => {
    members = [marko, ana];
    renderPage();
    expect(await screen.findByRole("rowheader", { name: "Marko Babić" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: t("members.unpaidOnly") }));

    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "Marko Babić" })).not.toBeInTheDocument());
    expect(screen.getByRole("rowheader", { name: "Ana Horvat" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/members?page=1&pageSize=20&unpaid=true", expect.anything());
  });

  it("exports the listed members with their groups and guardians as CSV", async () => {
    members = [marko, ana];
    renderPage();
    await screen.findByRole("rowheader", { name: "Marko Babić" });
    fireEvent.click(screen.getByRole("checkbox", { name: t("members.unpaidOnly") }));
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "Marko Babić" })).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: t("export.csv") }));

    await waitFor(() => expect(downloadMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith("/members?page=1&pageSize=100&unpaid=true", expect.anything());
    const [fileName, rows] = downloadMock.mock.calls[0] ?? [];
    expect(fileName).toMatch(/^members-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(rows).toEqual([
      ["Name", "Surname", "Birthday", "Email", "Phone", "Groups", "Guardian 1 name", "Guardian 1 email", "Guardian 1 phone"],
      ["Ana", "Horvat", "2014-03-12", "", "", "Petra - Monday - 5:00 PM - 6:30 PM", "Iva Horvat", "", "+385 91 123 4567"],
    ]);
  });

  it("shows an error when the export cannot be loaded", async () => {
    renderPage();
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    fetchMock.mockRejectedValue(new ApiError("INTERNAL_ERROR", 500));

    fireEvent.click(screen.getByRole("button", { name: t("export.csv") }));

    expect(await screen.findByText(t("error.INTERNAL_ERROR"))).toBeInTheDocument();
    expect(downloadMock).not.toHaveBeenCalled();
  });

  it("offers a trainer no export and no delete, but lets them edit", async () => {
    fetchMock.mockImplementationOnce(async () => ({
      userId: "9",
      name: "Petra",
      surname: "Kovač",
      email: "petra@example.com",
      role: "trainer",
      org: { id: "1", name: "SPK Minotaur" },
    }));
    renderPage();
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    expect(screen.queryByRole("button", { name: t("export.csv") })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("members.editLabel", { name: "Ana Horvat" }) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("members.deleteLabel", { name: "Ana Horvat" }) })).not.toBeInTheDocument();
  });

  it("searches by name, surname or email and starts again from the first page", async () => {
    const others = Array.from({ length: 20 }, (_, index) => ({ ...marko, id: `m${index}`, name: `Marko${index}` }));
    members = [...others, ana];
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.pagination.next") }));
    expect(await screen.findByRole("rowheader", { name: "Ana Horvat" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(t("members.search")), { target: { value: "  horvat " } });

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/members?page=1&pageSize=20&search=horvat", expect.anything()),
    );
    await waitFor(() => expect(screen.queryByRole("rowheader", { name: "Marko0 Babić" })).not.toBeInTheDocument());
    expect(screen.getByRole("rowheader", { name: "Ana Horvat" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: t("members.pagination.label") })).not.toBeInTheDocument();
  });

  it("opens the search, filter and page in the address", async () => {
    members = manyMarkos();
    renderPage("/members?search=marko&page=2");
    expect(await screen.findByRole("rowheader", { name: "Marko20 Babić" })).toBeInTheDocument();
    expect(screen.getByLabelText(t("members.search"))).toHaveValue("marko");
    expect(fetchMock).toHaveBeenCalledWith("/members?page=2&pageSize=20&search=marko", expect.anything());
  });

  it("keeps the search, filter and page in the address", async () => {
    members = manyMarkos();
    const router = renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.pagination.next") }));
    await waitFor(() => expect(router.state.location.search).toEqual({ page: 2 }));

    fireEvent.change(screen.getByLabelText(t("members.search")), { target: { value: "marko " } });
    await waitFor(() => expect(router.state.location.search).toEqual({ search: "marko" }));
    // The field keeps the space, so typing can go on.
    expect(screen.getByLabelText(t("members.search"))).toHaveValue("marko ");

    fireEvent.click(screen.getByRole("checkbox", { name: t("members.unpaidOnly") }));
    await waitFor(() => expect(router.state.location.search).toEqual({ search: "marko", unpaid: true }));
  });

  it("clears the search field when the address loses its search", async () => {
    const router = renderPage("/members?search=ana");
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    await router.navigate({ to: "/members" });
    await waitFor(() => expect(screen.getByLabelText(t("members.search"))).toHaveValue(""));
  });

  it("does not come back when leaving right after typing", async () => {
    const router = renderPage();
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    fireEvent.change(screen.getByLabelText(t("members.search")), { target: { value: "ana" } });
    await router.navigate({ to: "/groups" });
    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 50));
    expect(router.state.location.pathname).toBe("/groups");
  });

  it("goes to the last page when the address names one past it", async () => {
    members = manyMarkos();
    const router = renderPage("/members?page=9");
    expect(await screen.findByRole("rowheader", { name: "Marko44 Babić" })).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ page: 3 });
  });

  it("ignores unreadable values in the address", async () => {
    renderPage("/members?page=abc&unpaid=maybe");
    expect(await screen.findByRole("rowheader", { name: "Ana Horvat" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/members?page=1&pageSize=20", expect.anything());
  });

  it("says when no member matches the search", async () => {
    renderPage();
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    fireEvent.change(screen.getByLabelText(t("members.search")), { target: { value: "nobody" } });
    expect(await screen.findByText(t("members.searchEmpty"))).toBeInTheDocument();
  });

  it("says when nobody has an unpaid past month", async () => {
    members = [marko];
    renderPage();
    fireEvent.click(await screen.findByRole("checkbox", { name: t("members.unpaidOnly") }));
    expect(await screen.findByText(t("members.unpaidEmpty"))).toBeInTheDocument();
  });

  it("tells that a member's account follows the edit, and shows a taken login email on the email field", async () => {
    members = [{ ...marko, email: "marko@example.com", user: { id: "7", role: "trainer" } }];
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.editLabel", { name: "Marko Babić" }) }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    expect(within(dialog).getByText(t("memberForm.accountHint"))).toBeInTheDocument();

    const memberFields = within(within(dialog).getByRole("group", { name: t("memberForm.member") }));
    const email = memberFields.getByLabelText(new RegExp(`^${t("memberForm.email")}`));
    fireEvent.change(email, { target: { value: "admin@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.saveChanges") }));

    expect(await memberFields.findByText(t("memberForm.error.emailTaken"))).toBeInTheDocument();
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(memberFields.getAllByText(t("memberForm.error.emailTaken"))).toHaveLength(1);
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says nothing about an account for a member without one", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.editLabel", { name: "Ana Horvat" }) }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    expect(within(dialog).queryByText(t("memberForm.accountHint"))).not.toBeInTheDocument();
  });

  it("labels trainers", async () => {
    members = [{ ...marko, user: { id: "7", role: "trainer" } }];
    renderPage();
    const row = (await screen.findByRole("rowheader", { name: /Marko Babić/ })).closest("tr");
    expect(within(row as HTMLElement).getByText(t("members.trainerLabel"))).toBeInTheDocument();
  });

  it("shows the empty state when there are no members", async () => {
    members = [];
    renderPage();
    expect(await screen.findByText(t("members.empty"))).toBeInTheDocument();
  });

  it("shows field errors and sends nothing when required fields are missing", async () => {
    renderPage();
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.submit") }));

    expect(within(dialog).getByText(t("memberForm.error.name"))).toBeInTheDocument();
    expect(within(dialog).queryByText(t("memberForm.error.birthday"))).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/members", expect.anything(), expect.anything());
  });

  it("asks for a guardian when the member is a minor", async () => {
    renderPage();
    const dialog = await openDialog();
    fill(dialog, t("memberForm.name"), "Luka");
    fill(dialog, `${t("memberForm.surname")} (${t("common.optional")})`, "Horvat");
    fill(dialog, t("memberForm.birthday"), "2016-06-01");
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.submit") }));

    expect(within(dialog).getByText(t("memberForm.error.guardianRequired", { age: 18 }))).toBeInTheDocument();
  });

  it("saves a member, closes the popup and shows the new row", async () => {
    renderPage();
    await screen.findByRole("rowheader", { name: "Ana Horvat" });
    const dialog = await openDialog();
    fill(dialog, t("memberForm.name"), "Marko");
    fill(dialog, `${t("memberForm.surname")} (${t("common.optional")})`, "Babić");
    fill(dialog, t("memberForm.birthday"), "1990-05-01");
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.submit") }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      "/members",
      expect.anything(),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Marko", surname: "Babić", birthday: "1990-05-01", guardians: [] }),
      }),
    );
    expect(await screen.findByRole("rowheader", { name: "Marko Babić" })).toBeInTheDocument();
  });

  it("splits a pasted full name into name and surname, for the member and a guardian", async () => {
    renderPage();
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.guardianAdd") }));
    const names = within(dialog).getAllByLabelText(t("memberForm.name"));
    const surnames = within(dialog).getAllByLabelText(new RegExp(`^${t("memberForm.surname")}`));
    expect(names).toHaveLength(2);

    names.forEach((input, index) => {
      fireEvent.paste(input, { clipboardData: { getData: () => "Marina Lapadatović" } });
      expect(input).toHaveValue("Marina");
      expect(surnames[index]).toHaveValue("Lapadatović");
    });
  });

  it("leaves a paste alone when it would overwrite a surname or part of a name", async () => {
    renderPage();
    const dialog = await openDialog();
    const name = within(dialog).getByLabelText<HTMLInputElement>(t("memberForm.name"));
    const surname = within(dialog).getByLabelText(new RegExp(`^${t("memberForm.surname")}`));
    // fireEvent returns false when the handler took over the paste.
    const paste = () => fireEvent.paste(name, { clipboardData: { getData: () => "Marina Lapadatović" } });

    fireEvent.change(surname, { target: { value: "Horvat" } });
    expect(paste()).toBe(true);
    expect(surname).toHaveValue("Horvat");

    fireEvent.change(surname, { target: { value: "" } });
    fireEvent.change(name, { target: { value: "Ana" } });
    name.setSelectionRange(3, 3);
    expect(paste()).toBe(true);
    expect(name).toHaveValue("Ana");
    expect(surname).toHaveValue("");

    name.setSelectionRange(0, 3);
    expect(paste()).toBe(false);
    expect(name).toHaveValue("Marina");
    expect(surname).toHaveValue("Lapadatović");
  });

  it("saves a member with only a name", async () => {
    renderPage();
    const dialog = await openDialog();
    fill(dialog, t("memberForm.name"), "Marko");
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/members",
        expect.anything(),
        expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Marko", guardians: [] }) }),
      ),
    );
  });

  it("shows a member without a surname by name", async () => {
    members = [{ ...marko, surname: null }];
    renderPage();
    expect(await screen.findByRole("rowheader", { name: "Marko" })).toBeInTheDocument();
  });

  it("requires a surname for a member with an account", async () => {
    members = [{ ...marko, user: { id: "7", role: "trainer" } }];
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.editLabel", { name: "Marko Babić" }) }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    fill(dialog, t("memberForm.surname"), "");
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.saveChanges") }));
    expect(within(dialog).getByText(t("memberForm.error.surname"))).toBeInTheDocument();
  });

  it("saves a member without a birthday", async () => {
    renderPage();
    const dialog = await openDialog();
    fill(dialog, t("memberForm.name"), "Marko");
    fill(dialog, `${t("memberForm.surname")} (${t("common.optional")})`, "Babić");
    fireEvent.click(within(dialog).getByRole("button", { name: t("memberForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/members",
        expect.anything(),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ name: "Marko", surname: "Babić", guardians: [] }),
        }),
      ),
    );
  });

  it("deletes a member after confirming", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.deleteLabel", { name: "Ana Horvat" }) }));
    const confirm = screen.getByRole("dialog", { name: t("members.deleteConfirmTitle", { name: "Ana Horvat" }) });
    fireEvent.click(within(confirm).getByRole("button", { name: t("common.delete") }));

    expect(await screen.findByText(t("members.empty"))).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/members/1", expect.anything(), expect.objectContaining({ method: "DELETE" }));
  });

  it("goes back a page when the last page empties out", async () => {
    const others = Array.from({ length: 20 }, (_, index) => ({ ...marko, id: `m${index}`, name: `Marko${index}` }));
    members = [...others, ana];
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.pagination.next") }));
    fireEvent.click(await screen.findByRole("button", { name: t("members.deleteLabel", { name: "Ana Horvat" }) }));
    const confirm = screen.getByRole("dialog", { name: t("members.deleteConfirmTitle", { name: "Ana Horvat" }) });
    fireEvent.click(within(confirm).getByRole("button", { name: t("common.delete") }));

    expect(await screen.findByRole("rowheader", { name: "Marko0 Babić" })).toBeInTheDocument();
  });
});
