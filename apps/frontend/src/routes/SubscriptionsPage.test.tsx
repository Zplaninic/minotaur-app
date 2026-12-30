import type {
  DiscountBody,
  DiscountResponse,
  MeResponse,
  OverduePaymentsResponse,
  SubscriptionBody,
  SubscriptionResponse,
  SubscriptionSummaryResponse,
} from "@repo/shared";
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

const kids: SubscriptionResponse = {
  id: "1",
  name: "Kids 2x",
  billing: "monthly",
  sessionsPerWeek: 2,
  price: 4550,
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

let me: MeResponse;
let subscriptions: SubscriptionResponse[];
let discounts: DiscountResponse[];
let conflict: boolean;
let overdue: OverduePaymentsResponse;
let waivedMembers: SubscriptionSummaryResponse["waivedMembers"];
let paidMembers: SubscriptionSummaryResponse["paidMembers"];

const summaryFor = (month: string): SubscriptionSummaryResponse =>
  month === "2026-12"
    ? {
        month,
        members: 3,
        paid: 1,
        unpaid: 2,
        expected: 13500,
        collected: 4500,
        open: 9000,
        bySubscription: [{ id: "1", name: "Kids 2x", members: 3, paid: 1, expected: 13500, collected: 4500 }],
        waivedMembers,
        paidMembers,
        unpaidMembers: [
          { id: "4", name: "Leo", surname: "Perić", subscription: { id: "1", name: "Kids 2x" }, attendedSessions: 7, owed: 4500, paidAmount: null },
          { id: "5", name: "Nora", surname: "Jurić", subscription: { id: "1", name: "Kids 2x" }, attendedSessions: 0, owed: 4500, paidAmount: null },
        ],
      }
    : { month, members: 0, paid: 0, unpaid: 0, expected: 0, collected: 0, open: 0, bySubscription: [], unpaidMembers: [], paidMembers: [], waivedMembers: [] };

const saved = (id: string, init: RequestInit | undefined): SubscriptionResponse => ({
  ...kids,
  ...(JSON.parse(String(init?.body)) as SubscriptionBody),
  id,
});

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2027, 0, 18, 18, 30));
  overdue = { items: [], total: 0 };
  waivedMembers = [];
  paidMembers = [{ id: "6", name: "Mia", surname: "Novak", subscription: { id: "1", name: "Kids 2x" }, paidAmount: 4500 }];
  me = admin;
  subscriptions = [kids];
  discounts = [{ id: "7", name: "Staff", percent: 50, createdAt: kids.createdAt, updatedAt: kids.updatedAt }];
  conflict = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (conflict && init?.method) {
      throw new ApiError("CONFLICT", 409);
    }
    if (path === "/discounts" && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as DiscountBody;
      const created = { ...body, id: "8", createdAt: kids.createdAt, updatedAt: kids.updatedAt };
      discounts = [...discounts, created];
      return created;
    }
    if (path === "/discounts/7" && init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as DiscountBody;
      discounts = discounts.map((item) => (item.id === "7" ? { ...item, ...body } : item));
      return discounts[0];
    }
    if (path === "/discounts") {
      return { items: discounts };
    }
    if (path === "/subscriptions" && init?.method === "POST") {
      const created = saved("2", init);
      subscriptions = [...subscriptions, created];
      return created;
    }
    if (path === "/subscriptions/1" && init?.method === "PUT") {
      const updated = saved("1", init);
      subscriptions = subscriptions.map((item) => (item.id === "1" ? updated : item));
      return updated;
    }
    const summary = /^\/subscriptions\/summary\?month=(\d{4}-\d{2})$/.exec(path);
    if (summary) {
      return summaryFor(summary[1] ?? "");
    }
    if (path === "/members/4/months/2026-12/waived" && init?.method === "PUT") {
      const { waived, reason } = JSON.parse(String(init.body)) as { waived: boolean; reason: string | null };
      waivedMembers = waived
        ? [{ id: "4", name: "Leo", surname: "Perić", subscription: { id: "1", name: "Kids 2x" }, reason }]
        : [];
      return undefined;
    }
    if (path === "/members/4/months/2026-12/paid" && init?.method === "PUT") {
      overdue = { items: [], total: 0 };
      return undefined;
    }
    if (path === "/members/6/months/2026-12/paid" && init?.method === "PUT") {
      paidMembers = [];
      return undefined;
    }
    if (path === "/subscriptions/overdue") {
      return overdue;
    }
    if (path === "/subscriptions") {
      return { items: subscriptions };
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: ["/subscriptions"] }) })} />
    </QueryClientProvider>,
  );

const openAddDialog = async () => {
  fireEvent.click(await screen.findByRole("button", { name: t("subscriptions.add") }));
  return screen.getByRole("dialog", { name: t("subscriptionForm.title") });
};

const fill = (dialog: HTMLElement, values: { name?: string; sessionsPerWeek?: string; price?: string }) => {
  const fields = [
    ["subscriptionForm.name", values.name],
    ["subscriptionForm.sessionsPerWeek", values.sessionsPerWeek],
    ["subscriptionForm.price", values.price],
  ] as const;
  for (const [label, value] of fields) {
    if (value !== undefined) {
      fireEvent.change(within(dialog).getByLabelText(t(label)), { target: { value } });
    }
  }
};

const save = (dialog: HTMLElement) =>
  fireEvent.click(within(dialog).getByRole("button", { name: t("subscriptionForm.submit") }));

describe("SubscriptionsPage", () => {
  it("lists subscriptions with sessions per week and price", async () => {
    renderPage();
    const row = (await screen.findByRole("rowheader", { name: "Kids 2x" })).closest("tr") as HTMLElement;
    expect(within(row).getByRole("cell", { name: "2" })).toBeInTheDocument();
    expect(within(row).getByRole("cell", { name: "€45.50 per month" })).toBeInTheDocument();
  });

  it("shows the empty state when there are no subscriptions", async () => {
    subscriptions = [];
    renderPage();
    expect(await screen.findByText(t("subscriptions.empty"))).toBeInTheDocument();
  });

  it("tells a trainer they have no access and shows no subscriptions", async () => {
    me = { ...admin, role: "trainer" };
    renderPage();
    expect(await screen.findByRole("alert")).toHaveTextContent(t("auth.noAccess"));
    expect(screen.queryByRole("rowheader", { name: "Kids 2x" })).not.toBeInTheDocument();
  });

  it("adds a discount, after showing what is missing", async () => {
    renderPage();
    const section = within(await screen.findByRole("region", { name: t("discounts.title") }));
    fireEvent.click(section.getByRole("button", { name: t("discounts.add") }));
    const dialog = within(screen.getByRole("dialog", { name: t("discountForm.title") }));
    fireEvent.click(dialog.getByRole("button", { name: t("discountForm.submit") }));
    expect(dialog.getByText(t("discountForm.error.name"))).toBeInTheDocument();
    expect(dialog.getByText(t("discountForm.error.percent"))).toBeInTheDocument();

    fireEvent.change(dialog.getByLabelText(t("discountForm.name")), { target: { value: "Family, 2 members" } });
    fireEvent.change(dialog.getByLabelText(t("discountForm.percent")), { target: { value: "10" } });
    fireEvent.click(dialog.getByRole("button", { name: t("discountForm.submit") }));

    const row = (await section.findByRole("rowheader", { name: "Family, 2 members" })).closest("tr") as HTMLElement;
    expect(within(row).getByRole("cell", { name: "10%" })).toBeInTheDocument();
  });

  it("edits a discount", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("discounts.editLabel", { name: "Staff" }) }));
    const dialog = within(screen.getByRole("dialog", { name: t("discountForm.editTitle") }));
    expect(dialog.getByText(t("discountForm.editHint"))).toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText(t("discountForm.percent")), { target: { value: "60" } });
    fireEvent.click(dialog.getByRole("button", { name: t("discountForm.submit") }));
    expect(await screen.findByRole("cell", { name: "60%" })).toBeInTheDocument();
  });

  it("shows field errors and sends nothing when the form is empty", async () => {
    renderPage();
    const dialog = await openAddDialog();
    save(dialog);

    expect(within(dialog).getByText(t("subscriptionForm.error.name"))).toBeInTheDocument();
    expect(within(dialog).getByText(t("subscriptionForm.error.sessionsPerWeek"))).toBeInTheDocument();
    expect(within(dialog).getByText(t("subscriptionForm.error.price"))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/subscriptions", expect.anything(), expect.anything());
  });

  it("adds a subscription with a price in euros, closes the popup and shows the new row", async () => {
    renderPage();
    const dialog = await openAddDialog();
    fill(dialog, { name: "Adults 3x", sessionsPerWeek: "3", price: "60,00" });
    save(dialog);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      "/subscriptions",
      expect.anything(),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ billing: "monthly", name: "Adults 3x", sessionsPerWeek: 3, price: 6000 }),
      }),
    );
    expect(await screen.findByRole("rowheader", { name: "Adults 3x" })).toBeInTheDocument();
  });

  it("adds a daily subscription, without sessions per week", async () => {
    renderPage();
    const dialog = await openAddDialog();
    fireEvent.click(within(dialog).getByRole("radio", { name: t("subscriptionForm.billing.daily") }));
    expect(within(dialog).queryByLabelText(t("subscriptionForm.sessionsPerWeek"))).not.toBeInTheDocument();
    fill(dialog, { name: "Daily" });
    fireEvent.change(within(dialog).getByLabelText(t("subscriptionForm.pricePerDay")), { target: { value: "8" } });
    save(dialog);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      "/subscriptions",
      expect.anything(),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ billing: "daily", name: "Daily", sessionsPerWeek: null, price: 800 }),
      }),
    );
    expect(await screen.findByRole("cell", { name: "€8.00 per day" })).toBeInTheDocument();
  });

  it("edits a subscription starting from its current values", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("subscriptions.editLabel", { name: "Kids 2x" }) }));
    const dialog = screen.getByRole("dialog", { name: t("subscriptionForm.editTitle") });
    expect(within(dialog).getByLabelText(t("subscriptionForm.price"))).toHaveValue("45.50");
    expect(within(dialog).queryByRole("radio")).not.toBeInTheDocument();

    fill(dialog, { sessionsPerWeek: "1", price: "30" });
    save(dialog);

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      "/subscriptions/1",
      expect.anything(),
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ billing: "monthly", name: "Kids 2x", sessionsPerWeek: 1, price: 3000 }),
      }),
    );
    expect(await screen.findByRole("cell", { name: "€30.00 per month" })).toBeInTheDocument();
  });

  it("shows a taken name next to the name field", async () => {
    conflict = true;
    renderPage();
    const dialog = await openAddDialog();
    fill(dialog, { name: "Kids 2x", sessionsPerWeek: "2", price: "45" });
    save(dialog);

    expect(await within(dialog).findByText(t("subscriptionForm.error.nameTaken"))).toBeInTheDocument();
  });
});

describe("SubscriptionsPage, payments", () => {
  it("shows a month's totals and steps between months", async () => {
    renderPage();
    expect(await screen.findByText(t("payments.empty", { month: "January 2027" }))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("payments.nextMonth") })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: t("payments.previousMonth") }));

    const figure = async (label: Parameters<typeof t>[0]) =>
      (await screen.findByText(t(label), { selector: "dt" })).nextElementSibling;
    expect(await figure("payments.expected")).toHaveTextContent("€135.00");
    expect(await figure("payments.collected")).toHaveTextContent("€45.00");
    expect(await figure("payments.open")).toHaveTextContent("€90.00");
    const payments = screen.getByRole("region", { name: t("payments.title") });
    const row = within(payments).getByRole("rowheader", { name: "Kids 2x" }).closest("tr") as HTMLElement;
    expect(within(row).getByText("€45.00 of €135.00")).toBeInTheDocument();
  });

  it("lists who has not paid in the month and how often they trained, without amounts", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("payments.previousMonth") }));
    const table = await screen.findByRole("table", {
      name: t("payments.unpaidMembers.caption", { month: "December 2026" }),
    });
    expect(within(table).getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Leo Perić", "Nora Jurić"]);
    expect(within(table).getAllByRole("cell", { name: "Kids 2x" })).toHaveLength(2);
    expect(within(table).getByRole("columnheader", { name: t("payments.unpaidMembers.trainings") })).toBeInTheDocument();
    expect(within(table).getByRole("row", { name: /^Leo Perić Kids 2x 7/ })).toBeInTheDocument();
    expect(within(table).getByRole("row", { name: /^Nora Jurić Kids 2x 0/ })).toBeInTheDocument();
    expect(within(table).queryByText(/€/)).not.toBeInTheDocument();
  });

  it("waives a month with a reason and undoes it", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("payments.previousMonth") }));
    const names = { name: "Leo Perić", month: "December 2026" };
    fireEvent.click(await screen.findByRole("button", { name: t("waive.label", names) }));
    const dialog = within(screen.getByRole("dialog", { name: t("waive.title", { name: "Leo Perić" }) }));
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "Injury" } });
    fireEvent.click(dialog.getByRole("button", { name: t("waive.submit") }));

    const table = await screen.findByRole("table", { name: t("waived.caption", { month: "December 2026" }) });
    expect(within(table).getByRole("cell", { name: "Injury" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    fireEvent.click(within(table).getByRole("button", { name: t("waived.undoLabel", names) }));
    await waitFor(() => expect(table).not.toBeInTheDocument());
  });

  it("undoes a payment after asking", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t("payments.previousMonth") }));
    fireEvent.click(await screen.findByText(t("paidMembers.title", { count: "1" })));
    const label = t("undoPayment.label", { name: "Mia Novak", month: "December 2026" });
    fireEvent.click(screen.getByRole("button", { name: label }));
    const path = "/members/6/months/2026-12/paid";
    expect(fetchMock).not.toHaveBeenCalledWith(path, expect.anything(), expect.anything());

    const dialog = screen.getByRole("dialog", { name: t("undoPayment.title", { name: "Mia Novak" }) });
    fireEvent.click(within(dialog).getByRole("button", { name: t("undoPayment.button") }));
    await waitFor(() => expect(screen.queryByText(t("paidMembers.title", { count: "1" }))).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith(
      path,
      expect.anything(),
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ paid: false }) }),
    );
  });

  it("does not go back before December 2026", async () => {
    renderPage();
    const previous = await screen.findByRole("button", { name: t("payments.previousMonth") });
    fireEvent.click(previous);
    expect(await screen.findByText("December 2026")).toBeInTheDocument();
    expect(previous).toBeDisabled();
  });

  it("lists members who have not paid a past month", async () => {
    overdue = {
      items: [
        {
          id: "4",
          name: "Leo",
          surname: "Perić",
          archived: false,
          months: [
            { month: "2026-12", subscription: { id: "1", name: "Kids 2x" }, days: null, amount: 4500, paidAmount: null },
            { month: "2027-01", subscription: { id: "1", name: "Kids 2x" }, days: null, amount: 4500, paidAmount: null },
          ],
          total: 9000,
        },
      ],
      total: 9000,
    };
    renderPage();
    const row = (await screen.findByRole("rowheader", { name: "Leo Perić" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("December 2026: Kids 2x, €45.00")).toBeInTheDocument();
    expect(within(row).getByText("January 2027: Kids 2x, €45.00")).toBeInTheDocument();
    expect(within(row).getByText("€90.00")).toBeInTheDocument();
    expect(screen.getByText(t("overdue.total", { total: "€90.00" }))).toBeInTheDocument();
  });

  it("marks an archived member's month paid after asking", async () => {
    const december = { month: "2026-12", subscription: { id: "1", name: "Kids 2x" }, days: null, amount: 4500, paidAmount: null };
    overdue = {
      items: [{ id: "4", name: "Leo", surname: "Perić", archived: true, months: [december], total: 4500 }],
      total: 4500,
    };
    renderPage();
    expect(await screen.findByText(t("overdue.archived"))).toBeInTheDocument();
    const label = t("overdue.markPaid.label", { name: "Leo Perić", month: "December 2026" });
    fireEvent.click(screen.getByRole("button", { name: label }));
    const path = "/members/4/months/2026-12/paid";
    expect(fetchMock).not.toHaveBeenCalledWith(path, expect.anything(), expect.anything());

    const dialog = screen.getByRole("dialog", { name: t("overdue.markPaid.title", { name: "Leo Perić" }) });
    fireEvent.click(within(dialog).getByRole("button", { name: t("overdue.markPaid") }));

    expect(await screen.findByText(t("overdue.empty"))).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      path,
      expect.anything(),
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ paid: true }) }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows what was already paid of a month that is not paid in full", async () => {
    const december = { month: "2026-12", subscription: { id: "1", name: "Daily" }, days: 4, amount: 1600, paidAmount: 1600 };
    overdue = {
      items: [{ id: "4", name: "Leo", surname: "Perić", archived: false, months: [december], total: 1600 }],
      total: 1600,
    };
    renderPage();
    expect(
      await screen.findByText(t("payment.partlyPaid", { paid: "€16.00", total: "€32.00" })),
    ).toBeInTheDocument();
  });

  it("says when everyone has paid", async () => {
    renderPage();
    expect(await screen.findByText(t("overdue.empty"))).toBeInTheDocument();
  });
});
