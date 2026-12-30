import type {
  DashboardResponse,
  GroupResponse,
  MeResponse,
  OverduePaymentsResponse,
  SubscriptionSummaryResponse,
} from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import styles from "../features/dashboard/Dashboard.module.css";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));

const fetchMock = vi.mocked(api.fetch);

const trainer: MeResponse = {
  userId: "5",
  name: "Iva",
  surname: "Kovač",
  email: "iva@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};
const admin: MeResponse = { ...trainer, role: "admin" };

const group = (id: string, ownerId: string, surname: string, days: GroupResponse["days"], from: string): GroupResponse => ({
  id,
  owner: { id: ownerId, name: "Ana", surname },
  days,
  from,
  to: "20:00",
  ageFrom: null,
  ageTo: null,
  maxMembers: null,
  memberCount: 6,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
});

let me: MeResponse;
let dashboard: DashboardResponse;
let dashboardFails: boolean;
let summary: SubscriptionSummaryResponse;
let overdue: OverduePaymentsResponse;

beforeEach(() => {
  me = trainer;
  dashboardFails = false;
  dashboard = {
    today: "2026-11-16",
    month: "2026-11",
    todayGroupIds: ["1", "2"],
    activeMembers: 42,
    withoutSubscription: [{ id: "31", name: "Nora", surname: "Jurić", groupIds: ["2", "3"] }],
    attendance: { expected: 8, attended: 6 },
  };
  summary = {
    month: "2026-11",
    members: 3,
    paid: 1,
    unpaid: 2,
    expected: 13500,
    collected: 4500,
    open: 9000,
    bySubscription: [],
    unpaidMembers: [],
    paidMembers: [],
    waivedMembers: [],
  };
  overdue = {
    items: [{ id: "40", name: "Leo", surname: "Perić", archived: false, months: [], total: 4500 }],
    total: 4500,
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path) => {
    switch (path) {
      case "/me":
        return me;
      case "/dashboard":
        if (dashboardFails) {
          throw new ApiError("INTERNAL_ERROR", 500);
        }
        return dashboard;
      case "/groups":
        return {
          items: [
            group("1", "8", "Babić", ["monday"], "17:00"),
            group("2", "5", "Kovač", ["monday", "wednesday"], "18:00"),
            group("3", "8", "Babić", ["tuesday"], "16:00"),
          ],
        };
      case "/subscriptions/summary?month=2026-11":
        return summary;
      case "/subscriptions/overdue":
        return overdue;
      default:
        throw new ApiError("NOT_FOUND", 404);
    }
  });
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: ["/"] }) })} />
    </QueryClientProvider>,
  );

const section = async (title: string) => (await screen.findByRole("heading", { name: title })).closest("section") as HTMLElement;

describe("HomePage", () => {
  it("greets the user by first name as the page heading", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { level: 1, name: t("home.greeting", { name: "Iva" }) })).toBeInTheDocument();
  });

  it("shows the first names without a subscription and the rest on request", async () => {
    dashboard = {
      ...dashboard,
      withoutSubscription: Array.from({ length: 14 }, (_, index) => ({
        id: String(100 + index),
        name: `Ime${index}`,
        surname: "Proba",
        groupIds: ["2"],
      })),
    };
    renderPage();
    expect(await screen.findByRole("link", { name: "Ime11 Proba" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Ime12 Proba" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("dashboard.attention.showAll", { count: "14" }) }));
    expect(screen.getByRole("link", { name: "Ime13 Proba" })).toBeInTheDocument();
  });

  it("lists today's trainings, the trainer's own group first, each linking to its attendance", async () => {
    renderPage();
    const today = await section(t("dashboard.today.title"));
    const links = await within(today).findAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["6:00 PM – 8:00 PM, Ana Kovač", "5:00 PM – 8:00 PM, Ana Babić"]);
    expect(links[0]).toHaveAttribute("href", "/groups/2/attendance?month=2026-11");
    expect(within(today).getByText(t("dashboard.today.mine"))).toBeInTheDocument();
  });

  it("leaves out a group that has no session today, though today is one of its days", async () => {
    dashboard = { ...dashboard, todayGroupIds: ["2"] };
    renderPage();
    const today = await section(t("dashboard.today.title"));
    const links = await within(today).findAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/groups/2/attendance?month=2026-11"]);
  });

  it("lists unpaid months and members without a subscription", async () => {
    me = admin;
    renderPage();
    const attention = await section(t("dashboard.attention.title"));
    expect(
      await within(attention).findByRole("link", { name: "Not paid for November 2026: 2" }),
    ).toHaveAttribute("href", "/subscriptions");
    expect(
      within(attention).getByRole("link", { name: "Owing for earlier months: 1, €45.00 in total" }),
    ).toBeInTheDocument();
    expect(within(attention).getByText("No subscription in November 2026: 1")).toBeInTheDocument();
    expect(within(attention).getByRole("link", { name: "Nora Jurić" })).toHaveAttribute(
      "href",
      "/groups/2/attendance?month=2026-11",
    );
  });

  it("shows a trainer members without a subscription but no payments", async () => {
    renderPage();
    const attention = await section(t("dashboard.attention.title"));
    expect(await within(attention).findByText("No subscription in November 2026: 1")).toBeInTheDocument();
    expect(within(attention).queryByText(/Not paid|Owing/)).not.toBeInTheDocument();
  });

  it("says all is good when nothing needs attention", async () => {
    dashboard = { ...dashboard, withoutSubscription: [] };
    summary = { ...summary, unpaid: 0 };
    overdue = { items: [], total: 0 };
    renderPage();
    const attention = await section(t("dashboard.attention.title"));
    expect(await within(attention).findByText(t("dashboard.attention.allGood"))).toBeInTheDocument();
  });

  it("shows the month in numbers", async () => {
    me = admin;
    renderPage();
    const overview = await section(t("dashboard.overview.title"));
    expect(await within(overview).findByText("42")).toBeInTheDocument();
    expect(within(overview).getByText("75%")).toBeInTheDocument();
    expect(within(overview).getByText("€45.00")).toBeInTheDocument();
    expect(within(overview).getByText("of €135.00")).toBeInTheDocument();
  });

  it("shows a section only once those above it have settled, so nothing is pushed down", async () => {
    me = admin;
    let answerOverdue: () => void = () => undefined;
    const waiting = new Promise<void>((resolve) => {
      answerOverdue = resolve;
    });
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/subscriptions/overdue") {
        await waiting;
      }
      return answer?.(path, schema, init);
    });
    renderPage();
    const attention = await section(t("dashboard.attention.title"));
    const overview = await section(t("dashboard.overview.title"));
    await waitFor(() => expect(attention.parentElement).not.toHaveClass(styles.waiting ?? ""));
    expect(overview.parentElement).toHaveClass(styles.waiting ?? "");

    answerOverdue();
    await waitFor(() => expect(overview.parentElement).not.toHaveClass(styles.waiting ?? ""));
  });

  it("does not hold sections back when the dashboard fails to load", async () => {
    me = admin;
    dashboardFails = true;
    renderPage();
    const overview = await section(t("dashboard.overview.title"));
    await waitFor(() => expect(overview.parentElement).not.toHaveClass(styles.waiting ?? ""));
  });

  it("shows an error with a retry when the dashboard fails to load", async () => {
    dashboardFails = true;
    renderPage();
    const overview = await section(t("dashboard.overview.title"));
    expect(await within(overview).findByRole("alert")).toBeInTheDocument();

    dashboardFails = false;
    fireEvent.click(within(overview).getByRole("button", { name: t("common.retry") }));
    expect(await within(overview).findByText("42")).toBeInTheDocument();
  });

  describe("collecting emails", () => {
    const paths = () => fetchMock.mock.calls.map(([path]) => path).filter((path) => path.startsWith("/members/emails"));
    const writeText = vi.fn();

    beforeEach(() => {
      me = admin;
      writeText.mockReset().mockResolvedValue(undefined);
      vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
      const answer = fetchMock.getMockImplementation();
      fetchMock.mockImplementation(async (path, schema, init) =>
        path.startsWith("/members/emails")
          ? {
              memberCount: 3,
              emails: ["mum@example.com", "dad@example.com"],
              membersWithoutEmail: [{ id: "9", name: "Cvita", surname: "Novak" }],
            }
          : answer?.(path, schema, init),
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    const open = async () => {
      renderPage();
      fireEvent.click(await screen.findByRole("button", { name: t("collectEmails.open") }));
    };

    it("shows the month's emails and copies them", async () => {
      await open();
      expect(await screen.findByLabelText("Emails: 2 (members: 3)")).toHaveValue("mum@example.com, dad@example.com");
      expect(screen.getByText("Cvita Novak")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: t("collectEmails.copy") }));
      expect(await screen.findByText(t("collectEmails.copied"))).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith("mum@example.com, dad@example.com");
    });

    it("combines the filters, and offers no month for earlier unpaid months", async () => {
      await open();
      const group = await screen.findByLabelText(t("collectEmails.group"));
      await within(group).findAllByRole("option", { name: /Ana/ });
      fireEvent.change(screen.getByLabelText(t("collectEmails.payment")), { target: { value: "unpaid" } });
      fireEvent.change(group, { target: { value: "2" } });
      await waitFor(() => expect(paths().at(-1)).toMatch(/^\/members\/emails\?payment=unpaid&month=\d{4}-\d{2}&groupId=2$/));
      fireEvent.change(screen.getByLabelText(t("collectEmails.payment")), { target: { value: "overdue" } });
      await waitFor(() => expect(paths().at(-1)).toBe("/members/emails?payment=overdue&groupId=2"));
      expect(screen.getByLabelText(t("collectEmails.month"))).toBeDisabled();
    });

    it("does not offer the old list while the next one loads", async () => {
      await open();
      const copied = { name: t("collectEmails.copy") };
      fireEvent.click(await screen.findByRole("button", copied));
      await screen.findByText(t("collectEmails.copied"));
      let finish = () => {};
      const answer = fetchMock.getMockImplementation();
      fetchMock.mockImplementation(async (path, schema, init) => {
        if (path.startsWith("/members/emails")) {
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
        }
        return answer?.(path, schema, init);
      });
      fireEvent.change(screen.getByLabelText(t("collectEmails.payment")), { target: { value: "unpaid" } });
      expect(await screen.findByText(t("collectEmails.loading"))).toBeInTheDocument();
      expect(screen.queryByText(t("collectEmails.copied"))).not.toBeInTheDocument();
      finish();
      await waitFor(() => expect(screen.queryByText(t("collectEmails.loading"))).not.toBeInTheDocument());
      expect(screen.getByRole("button", copied)).toBeInTheDocument();
    });

    it("is not offered to trainers", async () => {
      me = trainer;
      renderPage();
      await screen.findByRole("heading", { level: 1, name: t("home.greeting", { name: "Iva" }) });
      expect(screen.queryByRole("button", { name: t("collectEmails.open") })).not.toBeInTheDocument();
    });
  });
});
