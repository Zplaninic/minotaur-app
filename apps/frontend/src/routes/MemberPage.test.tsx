import type { DiscountResponse, MemberDiscountResponse, MeResponse, MemberHistoryResponse, MemberResponse, SetMemberDiscountBody } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  guardians: [{ id: "1", name: "Iva", surname: "Horvat", email: "iva@example.com", phone: "+385 91 123 4567" }],
  isNew: false,
  createdAt: "2026-09-01T10:00:00.000Z",
};

const group = {
  id: "4",
  owner: { id: "3", name: "Marko", surname: "Trener" },
  days: ["monday" as const],
  from: "18:00",
  to: "19:00",
  ageFrom: null,
  ageTo: null,
  archived: false,
};

const family: DiscountResponse = {
  id: "2",
  name: "Family, 2 members",
  percent: 10,
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

let history: MemberHistoryResponse;
let discount: MemberDiscountResponse;
let me: MeResponse;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 16, 18, 30));
  me = admin;
  discount = { discount: null };
  history = {
    groups: [group],
    months: [
      { month: "2026-11", subscription: null, paid: false, paidAmount: null, waived: false, waivedReason: null, comment: null, groups: [{ group, sessions: 2, attended: 1 }] },
      {
        month: "2026-10",
        subscription: { id: "1", billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500, days: null, discountPercent: 20, amount: 3600 },
        paid: false,
        paidAmount: null,
        waived: false,
        waivedReason: null,
        comment: "Borrowed shoes",
        groups: [{ group: { ...group, archived: true }, sessions: 8, attended: 6 }],
      },
    ],
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (path === "/members/1") {
      return ana;
    }
    if (path === "/members/1/discount") {
      if (init?.method === "PUT") {
        const { discountId } = JSON.parse(String(init.body)) as SetMemberDiscountBody;
        discount = { discount: discountId === family.id ? family : null };
        return undefined;
      }
      return discount;
    }
    if (path === "/discounts") {
      return { items: [family] };
    }
    if (path === "/members/1/history") {
      return history;
    }
    if (path === "/guardians") {
      return { items: [] };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const renderPage = (path = "/members/1") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })} />
    </QueryClientProvider>,
  );

describe("MemberPage", () => {
  it("shows the member, their guardians, groups and months", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { level: 1, name: "Ana Horvat" })).toBeInTheDocument();
    expect(screen.getByText(/\(12 yrs\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "iva@example.com" })).toHaveAttribute("href", "mailto:iva@example.com");
    expect(screen.getByRole("link", { name: "+385 91 123 4567" })).toHaveAttribute("href", "tel:+385 91 123 4567");

    const groups = within(await screen.findByRole("region", { name: t("member.groups") }));
    expect(groups.getByRole("link")).toHaveAttribute("href", "/groups/4");

    const months = within(screen.getByRole("region", { name: t("member.months.title") }));
    const [, november, october] = months.getAllByRole("row");
    expect(within(november as HTMLElement).getByText(t("member.months.attended", { attended: 1, sessions: 2 }))).toBeInTheDocument();
    expect(within(november as HTMLElement).getByRole("link")).toHaveAttribute("href", "/groups/4/attendance?month=2026-11");
    // An archived group has no page to link to.
    expect(within(october as HTMLElement).queryByRole("link")).not.toBeInTheDocument();
    expect(within(october as HTMLElement).getByText("Kids 2x")).toBeInTheDocument();
    expect(within(october as HTMLElement).getByText("€36.00")).toBeInTheDocument();
    expect(within(october as HTMLElement).getByText("Discount 20%")).toBeInTheDocument();
    expect(within(october as HTMLElement).getByText(t("member.months.notPaid"))).toBeInTheDocument();
    expect(within(october as HTMLElement).getByText("Borrowed shoes")).toBeInTheDocument();
  });

  it("shows the empty states", async () => {
    history = { groups: [], months: [] };
    renderPage();
    expect(await screen.findByText(t("member.groupsEmpty"))).toBeInTheDocument();
    expect(screen.getByText(t("member.months.empty"))).toBeInTheDocument();
  });

  it("opens the edit form", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("members.edit") }));
    const dialog = screen.getByRole("dialog", { name: t("memberForm.editTitle") });
    expect(within(within(dialog).getByRole("group", { name: t("memberForm.member") })).getByLabelText(t("memberForm.name"))).toHaveValue("Ana");
  });

  it("picks a saved discount and takes it away again", async () => {
    renderPage();
    const section = within(await screen.findByRole("region", { name: t("member.discount") }));
    expect(await section.findByText(t("member.discountNone"))).toBeInTheDocument();

    const pick = async (option: string) => {
      fireEvent.click(section.getByRole("button", { name: t("member.discountEdit") }));
      const dialog = within(screen.getByRole("dialog", { name: t("memberDiscountForm.title") }));
      const select = await dialog.findByRole("combobox");
      const { value } = within(select).getByRole<HTMLOptionElement>("option", { name: option });
      fireEvent.change(select, { target: { value } });
      fireEvent.click(dialog.getByRole("button", { name: t("discountForm.submit") }));
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: t("memberDiscountForm.title") })).not.toBeInTheDocument(),
      );
    };

    await pick("Family, 2 members (10%)");
    expect(await section.findByText("Family, 2 members")).toBeInTheDocument();
    expect(section.getByText("10%")).toBeInTheDocument();

    await pick(t("memberDiscountForm.none"));
    expect(await section.findByText(t("member.discountNone"))).toBeInTheDocument();
  });

  it("does not show or fetch the discount for a trainer", async () => {
    me = { ...admin, role: "trainer" };
    renderPage();
    expect(await screen.findByRole("region", { name: t("member.months.title") })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: t("member.discount") })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([path]) => path)).not.toContain("/members/1/discount");
  });

  it("reports a member that does not exist", async () => {
    renderPage("/members/404");
    expect(await screen.findByText(t("error.NOT_FOUND"))).toBeInTheDocument();
  });
});
