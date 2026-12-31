import {
  MAX_MONTH_COMMENT_LENGTH,
  type GroupAttendanceResponse,
  type GroupResponse,
  type MeResponse,
  type MemberResponse,
  type SubscriptionResponse,
} from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { downloadCsv } from "../lib/downloadCsv";
import { translate as t } from "../lib/messages";
import { createAppRouter } from "./router";

vi.mock("../api/client", () => ({ api: { fetch: vi.fn() } }));
vi.mock("../lib/downloadCsv", () => ({ downloadCsv: vi.fn() }));

const fetchMock = vi.mocked(api.fetch);
const downloadMock = vi.mocked(downloadCsv);

// A trainer has an account on the team; the others are club members only.
const member = (id: string, name: string, surname: string, role: "child" | "member" | "trainer"): MemberResponse => ({
  id,
  orgId: "1",
  name,
  surname,
  birthday: "2020-03-12",
  user: role === "trainer" ? { id, role: "trainer" } : null,
  taxNumber: null,
  email: null,
  phone: null,
  guardians: [],
  isNew: false,
  createdAt: "2026-11-15T17:00:00.000Z",
});

const club = [
  member("4", "Leo", "Perić", "child"),
  member("5", "Nora", "Jurić", "child"),
  member("6", "Mia", "Novak", "child"),
  member("7", "Ivo", "Babić", "member"),
  member("9", "Ana", "Trener", "trainer"),
];

let everyone: MemberResponse[];

const trainer: MeResponse = {
  userId: "9",
  name: "Ana",
  surname: "Trener",
  email: "ana@example.com",
  role: "trainer",
  org: { id: "1", name: "SPK Minotaur" },
};
const admin: MeResponse = { ...trainer, role: "admin" };
let me: MeResponse;

const group: GroupResponse = {
  id: "1",
  owner: { id: "9", name: "Ana", surname: "Trener" },
  days: ["monday", "wednesday"],
  from: "18:00",
  to: "19:00",
  ageFrom: null,
  ageTo: null,
  maxMembers: null,
  memberCount: 2,
  createdAt: "2026-11-01T17:00:00.000Z",
  updatedAt: "2026-11-01T17:00:00.000Z",
};

const november = (): GroupAttendanceResponse => ({
  sessions: [
    { id: "11", date: "2026-11-11" },
    { id: "16", date: "2026-11-16" },
    { id: "18", date: "2026-11-18" },
  ],
  members: [
    {
      id: "4",
      name: "Leo",
      surname: "Perić",
      attendedSessionIds: ["11"],
      subscription: { id: "1", billing: "monthly", name: "Kids 1x", sessionsPerWeek: 1, price: 3000, days: null, discountPercent: 0, amount: 3000 },
      paid: true,
      paidAmount: 4500,
      waived: false,
      comment: "Injured knee",
      isNew: true,
    },
    {
      id: "5",
      name: "Nora",
      surname: "Jurić",
      attendedSessionIds: [],
      subscription: null,
      paid: false,
      paidAmount: null,
      waived: false,
      comment: null,
      isNew: false,
    },
  ],
});

let attendance: GroupAttendanceResponse;

const subscriptions: SubscriptionResponse[] = [
  {
    id: "1",
    name: "Kids 1x",
    billing: "monthly",
    sessionsPerWeek: 1,
    price: 3000,
    createdAt: "2026-11-01T17:00:00.000Z",
    updatedAt: "2026-11-01T17:00:00.000Z",
  },
  {
    id: "2",
    name: "Kids 2x",
    billing: "monthly",
    sessionsPerWeek: 2,
    price: 4500,
    createdAt: "2026-11-01T17:00:00.000Z",
    updatedAt: "2026-11-01T17:00:00.000Z",
  },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 10, 16, 18, 30));
  attendance = november();
  everyone = club;
  me = trainer;
  fetchMock.mockReset();
  downloadMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (path === "/me") {
      return me;
    }
    if (path === "/groups/1") {
      return group;
    }
    if (path === "/groups/1/attendance?month=2026-11") {
      return attendance;
    }
    if (path === "/groups/1/attendance?month=2026-12") {
      return { sessions: [], members: [] };
    }
    const tick = /^\/groups\/1\/sessions\/(\d+)\/attendance\/(\d+)$/.exec(path);
    if (tick) {
      const [, sessionId = "", memberId = ""] = tick;
      attendance = {
        ...attendance,
        members: attendance.members.map((member) =>
          member.id === memberId
            ? {
                ...member,
                attendedSessionIds:
                  init?.method === "PUT"
                    ? [...member.attendedSessionIds, sessionId]
                    : member.attendedSessionIds.filter((id) => id !== sessionId),
              }
            : member,
        ),
      };
      return undefined;
    }
    if (path === "/groups/1/sessions/month" && init?.method === "POST") {
      attendance = november();
      return undefined;
    }
    if (path === "/groups/1/members") {
      return {
        items: [
          { id: "4", name: "Leo", surname: "Perić", birthday: "2020-03-12", email: null, phone: null, guardians: [] },
          { id: "5", name: "Nora", surname: "Jurić", birthday: "2020-05-01", email: null, phone: null, guardians: [] },
          { id: "6", name: "Mia", surname: "Novak", birthday: "2019-09-09", email: null, phone: null, guardians: [] },
        ],
      };
    }
    const monthPaid = /^\/groups\/1\/months\/2026-11\/members\/(\d+)\/paid$/.exec(path);
    if (monthPaid) {
      const [, memberId = ""] = monthPaid;
      const { paid } = JSON.parse(String(init?.body)) as { paid: boolean };
      attendance = {
        ...attendance,
        members: attendance.members.map((member) => (member.id === memberId ? { ...member, paid } : member)),
      };
      return undefined;
    }
    const memberNew = /^\/members\/(\d+)\/new$/.exec(path);
    if (memberNew && init?.method === "PUT") {
      const [, memberId = ""] = memberNew;
      const { isNew } = JSON.parse(String(init.body)) as { isNew: boolean };
      attendance = {
        ...attendance,
        members: attendance.members.map((member) => (member.id === memberId ? { ...member, isNew } : member)),
      };
      return undefined;
    }
    const monthComment = /^\/groups\/1\/months\/2026-11\/members\/(\d+)\/comment$/.exec(path);
    if (monthComment) {
      const [, memberId = ""] = monthComment;
      const { comment } = JSON.parse(String(init?.body)) as { comment: string | null };
      attendance = {
        ...attendance,
        members: attendance.members.map((member) => (member.id === memberId ? { ...member, comment } : member)),
      };
      return undefined;
    }
    if (path === "/subscriptions/overdue") {
      return {
        items: [
          {
            id: "4",
            name: "Leo",
            surname: "Perić",
            archived: false,
            months: [{ month: "2026-10", subscription: { id: "1", name: "Kids 1x" }, days: null, amount: 3000, paidAmount: null }],
            total: 3000,
          },
        ],
        total: 3000,
      };
    }
    if (path === "/subscriptions") {
      return { items: subscriptions };
    }
    const monthSubscription = /^\/groups\/1\/months\/2026-11\/members\/(\d+)\/subscription$/.exec(path);
    if (monthSubscription) {
      const [, memberId = ""] = monthSubscription;
      const { subscriptionId } = JSON.parse(String(init?.body)) as { subscriptionId: string | null };
      const chosen = subscriptions.find((subscription) => subscription.id === subscriptionId);
      attendance = {
        ...attendance,
        members: attendance.members.map((member) =>
          member.id === memberId
            ? {
                ...member,
                subscription: chosen
                  ? {
                      id: chosen.id,
                      name: chosen.name,
                      billing: chosen.billing,
                      sessionsPerWeek: chosen.sessionsPerWeek,
                      price: chosen.price,
                      days: null,
                      discountPercent: 0,
                      amount: chosen.price,
                    }
                  : null,
              }
            : member,
        ),
      };
      return undefined;
    }
    const monthMember = /^\/groups\/1\/months\/2026-11\/members\/(\d+)$/.exec(path);
    if (monthMember) {
      const [, memberId = ""] = monthMember;
      attendance = {
        ...attendance,
        members:
          init?.method === "PUT"
            ? [
                ...attendance.members,
                {
                  id: memberId,
                  name: "Mia",
                  surname: "Novak",
                  attendedSessionIds: [],
                  subscription: null,
                  paid: false,
                  paidAmount: null,
                  waived: false,
                  comment: null,
                  isNew: false,
                },
              ]
            : attendance.members.filter((member) => member.id !== memberId),
      };
      return undefined;
    }
    if (path.startsWith("/members?")) {
      return { items: everyone, page: 1, pageSize: 100, total: everyone.length };
    }
    if (path === "/guardians") {
      return { items: [] };
    }
    if (path === "/members" && init?.method === "POST") {
      const created = member("8", "Marko", "Babić", "member");
      everyone = [...everyone, created];
      return created;
    }
    if (path === "/groups/1/sessions/18" && init?.method === "DELETE") {
      attendance = { ...attendance, sessions: attendance.sessions.filter((session) => session.id !== "18") };
      return undefined;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.style.removeProperty("--breakpoint-narrow");
  vi.unstubAllGlobals();
});

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <RouterProvider router={createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) })} />
    </QueryClientProvider>,
  );

const box = (name: string, date: string) =>
  screen.findByRole("checkbox", { name: t("attendance.checkboxLabel", { name, date }) });

describe("AttendancePage, wide screens", () => {
  it("shows the month as a grid and ticks a member", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    expect(await screen.findByText("November 2026")).toBeInTheDocument();
    expect(await box("Leo Perić", "Wed, Nov 11")).toBeChecked();

    const today = await box("Nora Jurić", "Mon, Nov 16");
    expect(today).not.toBeChecked();
    fireEvent.click(today);

    await waitFor(() => expect(today).toBeChecked());
    expect(fetchMock).toHaveBeenCalledWith(
      "/groups/1/sessions/16/attendance/5",
      expect.anything(),
      expect.objectContaining({ method: "PUT" }),
    );
  });

  it("shows each member's subscription for the month and changes it", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const subscriptionOf = (name: string) =>
      screen.findByRole("combobox", { name: t("attendance.subscriptionLabel", { name, month: "November 2026" }) });

    expect(await subscriptionOf("Leo Perić")).toHaveValue("1");
    const nora = await subscriptionOf("Nora Jurić");
    expect(nora).toHaveValue("");
    await within(nora).findByRole("option", { name: "Kids 2x" });

    fireEvent.change(nora, { target: { value: "2" } });

    await waitFor(() => expect(nora).toHaveValue("2"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/groups/1/months/2026-11/members/5/subscription",
      expect.anything(),
      expect.objectContaining({ method: "PUT", body: JSON.stringify({ subscriptionId: "2" }) }),
    );

    // Leo's month is paid, so it cannot go without a subscription; Nora's can.
    const leo = await subscriptionOf("Leo Perić");
    expect(within(leo).getByRole("option", { name: t("attendance.noSubscription") })).toBeDisabled();
    fireEvent.change(nora, { target: { value: "" } });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/groups/1/months/2026-11/members/5/subscription",
        expect.anything(),
        expect.objectContaining({ body: JSON.stringify({ subscriptionId: null }) }),
      ),
    );
    await waitFor(() => expect(nora).toHaveValue(""));
  });

  it("lets a daily subscription be paid, without showing its days and amount", async () => {
    const daily = { id: "3", name: "Daily", billing: "daily" as const, sessionsPerWeek: null, price: 800 };
    attendance = {
      ...attendance,
      members: attendance.members.map((member) =>
        member.id === "5" ? { ...member, subscription: { ...daily, days: 0, discountPercent: 0, amount: 0 } } : { ...member, subscription: { ...daily, days: 3, discountPercent: 0, amount: 2400 } },
      ),
    };
    renderAt("/groups/1/attendance?month=2026-11");
    expect(
      await screen.findByRole("checkbox", {
        name: t("attendance.paidLabel", { name: "Nora Jurić", month: "November 2026" }),
      }),
    ).toBeEnabled();
    expect(screen.queryByText(/€/)).not.toBeInTheDocument();
  });

  it("explains that a paid month keeps its subscription", async () => {
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/groups/1/months/2026-11/members/4/subscription") {
        throw new ApiError("CONFLICT", 409);
      }
      return answer?.(path, schema, init);
    });
    renderAt("/groups/1/attendance?month=2026-11");
    const leo = await screen.findByRole("combobox", {
      name: t("attendance.subscriptionLabel", { name: "Leo Perić", month: "November 2026" }),
    });
    fireEvent.change(leo, { target: { value: "" } });
    expect(await screen.findByText(t("attendance.paidKeepsSubscription"))).toBeInTheDocument();
  });

  it("marks a member's month paid only with a subscription", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const paidBox = (name: string) =>
      screen.findByRole("checkbox", { name: t("attendance.paidLabel", { name, month: "November 2026" }) });

    const leo = await paidBox("Leo Perić");
    expect(leo).toBeChecked();
    // Nora has no subscription, so her month cannot be paid.
    expect(await paidBox("Nora Jurić")).toBeDisabled();

    fireEvent.click(leo);
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/groups/1/months/2026-11/members/4/paid",
        expect.anything(),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ paid: false }) }),
      ),
    );
    await waitFor(() => expect(leo).not.toBeChecked());
  });

  it("lists new members last", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");
    const names = screen.getAllByRole("rowheader").map((header) => header.textContent);
    expect(names).toEqual([expect.stringContaining("Nora Jurić"), expect.stringContaining("Leo Perić")]);
  });

  it("shows the New badge and lets a member be marked as new or unmarked", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const leoRow = (await screen.findByRole("rowheader", { name: /Leo Perić/ })) as HTMLElement;
    expect(within(leoRow).getByText(t("member.newBadge"))).toBeInTheDocument();
    const noraRow = screen.getByRole("rowheader", { name: /Nora Jurić/ });
    expect(within(noraRow).queryByText(t("member.newBadge"))).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("attendance.edit") }));
    fireEvent.click(screen.getByRole("button", { name: t("attendance.markNewLabel", { name: "Nora Jurić" }) }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/members/5/new",
        expect.anything(),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ isNew: true }) }),
      ),
    );
    expect(await within(noraRow).findByText(t("member.newBadge"))).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("attendance.removeNewLabel", { name: "Leo Perić" }) }));
    await waitFor(() => expect(within(leoRow).queryByText(t("member.newBadge"))).not.toBeInTheDocument());
  });

  it("shows each member's comment for the month and saves an edit on blur", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const commentOf = (name: string) =>
      screen.findByRole("textbox", { name: t("attendance.commentLabel", { name, month: "November 2026" }) });

    expect(await commentOf("Leo Perić")).toHaveValue("Injured knee");
    const nora = await commentOf("Nora Jurić");
    expect(nora).toHaveValue("");

    fireEvent.change(nora, { target: { value: "  Moves to the evening group " } });
    fireEvent.blur(nora);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/groups/1/months/2026-11/members/5/comment",
        expect.anything(),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ comment: "Moves to the evening group" }) }),
      ),
    );
    await waitFor(() => expect(nora).toHaveValue("Moves to the evening group"));
  });

  it("does not save a comment that is too long", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const leo = await screen.findByRole("textbox", {
      name: t("attendance.commentLabel", { name: "Leo Perić", month: "November 2026" }),
    });

    fireEvent.change(leo, { target: { value: "a".repeat(MAX_MONTH_COMMENT_LENGTH + 1) } });
    fireEvent.blur(leo);

    expect(
      await screen.findByText(t("attendance.commentError.tooLong", { max: MAX_MONTH_COMMENT_LENGTH })),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/groups/1/months/2026-11/members/4/comment",
      expect.anything(),
      expect.anything(),
    );
  });

  it("marks members who have not paid a past month", async () => {
    me = admin;
    renderAt("/groups/1/attendance?month=2026-11");
    const leo = (await screen.findByRole("rowheader", { name: /Leo Perić/ })) as HTMLElement;
    expect(await within(leo).findByText(t("overdue.badge", { months: "Oct 2026" }))).toBeInTheDocument();
    const nora = screen.getByRole("rowheader", { name: /Nora Jurić/ });
    expect(within(nora).queryByText(/Unpaid/)).not.toBeInTheDocument();
  });

  it("keeps the header buttons in place, disabled, while the month loads", async () => {
    me = admin;
    const answer = fetchMock.getMockImplementation();
    fetchMock.mockImplementation((path, schema, init) =>
      path.startsWith("/groups/1/attendance") ? new Promise(() => {}) : (answer?.(path, schema, init) ?? Promise.reject(new Error(path))),
    );
    renderAt("/groups/1/attendance?month=2026-11");

    expect(await screen.findByRole("button", { name: t("export.csv") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("attendance.addMember") })).toBeDisabled();
  });

  it("exports the month with attendance and payments as CSV", async () => {
    me = admin;
    attendance = {
      ...attendance,
      members: attendance.members.map((member) =>
        member.subscription ? { ...member, subscription: { ...member.subscription, discountPercent: 20, amount: 2400 } } : member,
      ),
    };
    renderAt("/groups/1/attendance?month=2026-11");
    await screen.findByRole("rowheader", { name: /Leo Perić/ });

    expect(screen.getByText("Discount 20%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("export.csv") }));

    expect(downloadMock).toHaveBeenCalledWith("group-1-attendance-2026-11.csv", [
      ["Name", "Surname", "2026-11-11", "2026-11-16", "2026-11-18", "Attended", "Subscription", "Discount (%)", "Price (EUR)", "Paid", "Comment"],
      ["Leo", "Perić", "x", "", "", "1", "Kids 1x", "20", "24.00", "Yes", "Injured knee"],
      ["Nora", "Jurić", "", "", "", "0", "", "", "", "", ""],
    ]);
  });

  it("does not show a trainer who has not paid", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const leo = (await screen.findByRole("rowheader", { name: /Leo Perić/ })) as HTMLElement;
    expect(screen.queryByRole("button", { name: t("export.csv") })).not.toBeInTheDocument();
    expect(within(leo).queryByText(/Unpaid/)).not.toBeInTheDocument();
  });

  it("disables future sessions", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    expect(await box("Leo Perić", "Wed, Nov 18")).toBeDisabled();
    expect(screen.getByText(t("attendance.futureHint"))).toBeInTheDocument();
  });

  it("shows the buttons that change the list only while editing it", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");
    const changeButtons = () => [
      screen.queryByRole("button", { name: t("attendance.deleteSessionLabel", { date: "Wed, Nov 18" }) }),
      screen.queryByRole("button", { name: t("attendance.markNewLabel", { name: "Nora Jurić" }) }),
      screen.queryByRole("button", { name: t("attendance.removeMemberLabel", { name: "Nora Jurić", month: "November 2026" }) }),
    ];
    expect(changeButtons()).toEqual([null, null, null]);

    fireEvent.click(screen.getByRole("button", { name: t("attendance.edit") }));
    expect(changeButtons()).not.toContain(null);

    fireEvent.click(screen.getByRole("button", { name: t("attendance.editDone") }));
    expect(changeButtons()).toEqual([null, null, null]);
  });

  it("offers to delete only sessions nobody attended", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");
    fireEvent.click(screen.getByRole("button", { name: t("attendance.edit") }));
    expect(
      screen.queryByRole("button", { name: t("attendance.deleteSessionLabel", { date: "Wed, Nov 11" }) }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("attendance.deleteSessionLabel", { date: "Wed, Nov 18" }) }));
    const confirm = screen.getByRole("dialog", {
      name: t("attendance.deleteSessionConfirmTitle", { date: "Wed, Nov 18" }),
    });
    fireEvent.click(within(confirm).getByRole("button", { name: t("common.delete") }));
    await waitFor(() => expect(screen.queryByRole("columnheader", { name: /Nov 18/ })).not.toBeInTheDocument());
  });

  it("adds a group member to the month and removes a member without ticks", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");
    fireEvent.click(screen.getByRole("button", { name: t("attendance.edit") }));
    expect(
      screen.queryByRole("button", { name: t("attendance.removeMemberLabel", { name: "Leo Perić", month: "November 2026" }) }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: t("attendance.addMember") }));
    const dialog = screen.getByRole("dialog", { name: t("monthMemberForm.title") });
    const select = await within(dialog).findByLabelText(t("monthMemberForm.member"));
    expect(within(select).getAllByRole("option").map((option) => option.textContent)).toEqual([
      t("monthMemberForm.memberPlaceholder"),
      "Mia Novak",
      "Ivo Babić",
    ]);
    // Not the close button, so Enter adds the member.
    expect(select).toHaveFocus();
    fireEvent.change(select, { target: { value: "6" } });
    expect(within(dialog).queryByRole("checkbox", { name: t("monthMemberForm.joinGroup") })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: t("monthMemberForm.submit") }));
    expect(await box("Mia Novak", "Wed, Nov 11")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: t("attendance.removeMemberLabel", { name: "Mia Novak", month: "November 2026" }) }),
    );
    const confirm = screen.getByRole("dialog", {
      name: t("attendance.removeMemberConfirmTitle", { name: "Mia Novak", month: "November 2026" }),
    });
    fireEvent.click(within(confirm).getByRole("button", { name: t("common.remove") }));
    await waitFor(() =>
      expect(
        screen.queryByRole("checkbox", { name: t("attendance.checkboxLabel", { name: "Mia Novak", date: "Wed, Nov 11" }) }),
      ).not.toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/groups/1/months/2026-11/members/6",
      expect.anything(),
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("adds a member who is not in the group to the month and to the group", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");

    fireEvent.click(screen.getByRole("button", { name: t("attendance.addMember") }));
    const dialog = screen.getByRole("dialog", { name: t("monthMemberForm.title") });
    fireEvent.change(await within(dialog).findByLabelText(t("monthMemberForm.member")), { target: { value: "7" } });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: t("monthMemberForm.joinGroup") }));
    fireEvent.click(within(dialog).getByRole("button", { name: t("monthMemberForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/groups/1/months/2026-11/members/7",
        expect.anything(),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ joinGroup: true }) }),
      ),
    );
  });

  it("creates a new member and adds them to the month and the group", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await box("Leo Perić", "Wed, Nov 11");

    fireEvent.click(screen.getByRole("button", { name: t("attendance.addMember") }));
    const picker = screen.getByRole("dialog", { name: t("monthMemberForm.title") });
    fireEvent.click(await within(picker).findByRole("button", { name: t("monthMemberForm.newMember") }));

    const form = screen.getByRole("dialog", { name: t("memberForm.title") });
    const fill = (label: string, value: string) =>
      fireEvent.change(within(form).getByLabelText(label), { target: { value } });
    await within(form).findByLabelText(t("memberForm.name"));
    fill(t("memberForm.name"), "Marko");
    fill(`${t("memberForm.surname")} (${t("common.optional")})`, "Babić");
    fill(t("memberForm.birthday"), "1990-05-01");
    fireEvent.click(within(form).getByRole("button", { name: t("memberForm.submit") }));

    const reopened = await screen.findByRole("dialog", { name: t("monthMemberForm.title") });
    const select = await within(reopened).findByLabelText<HTMLSelectElement>(t("monthMemberForm.member"));
    await waitFor(() => expect(select.value).toBe("8"));
    fireEvent.click(await within(reopened).findByRole("checkbox", { name: t("monthMemberForm.joinGroup") }));
    fireEvent.click(within(reopened).getByRole("button", { name: t("monthMemberForm.submit") }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/groups/1/months/2026-11/members/8",
        expect.anything(),
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ joinGroup: true }) }),
      ),
    );
  });

  it("creates the sessions of an empty month", async () => {
    attendance = { sessions: [], members: november().members };
    renderAt("/groups/1/attendance?month=2026-11");
    fireEvent.click(
      await screen.findByRole("button", { name: t("attendance.createSessions", { days: "Monday, Wednesday" }) }),
    );

    expect(await box("Leo Perić", "Wed, Nov 11")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/groups/1/sessions/month",
      expect.anything(),
      expect.objectContaining({ method: "POST", body: JSON.stringify({ month: "2026-11" }) }),
    );
  });

  it("explains that sessions cannot be created for an earlier month", async () => {
    vi.setSystemTime(new Date(2027, 1, 16, 18, 30));
    renderAt("/groups/1/attendance?month=2026-12");
    expect(await screen.findByText(t("attendance.createOnlyNearMonths"))).toBeInTheDocument();
    // December 2026 is the first month: nothing before it.
    expect(screen.getByRole("button", { name: t("attendance.previousMonth") })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Create sessions/ })).not.toBeInTheDocument();
  });

  it("only adds sessions in the current or next month", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    fireEvent.click(await screen.findByRole("button", { name: t("attendance.addSession") }));
    const dialog = screen.getByRole("dialog", { name: t("sessionForm.title") });
    const input = within(dialog).getByLabelText(t("sessionForm.date"));
    expect(input).toHaveAttribute("min", "2026-11-01");
    expect(input).toHaveAttribute("max", "2026-12-31");

    fireEvent.change(input, { target: { value: "2026-10-20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: t("sessionForm.submit") }));
    expect(within(dialog).getByText(t("sessionForm.error.range"))).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith("/groups/1/sessions", expect.anything(), expect.anything());
  });

  it("opens the current month instead of one before December 2026", async () => {
    vi.setSystemTime(new Date(2026, 11, 16, 18, 30));
    renderAt("/groups/1/attendance?month=2026-10");
    expect(await screen.findByText("December 2026")).toBeInTheDocument();
  });

  it("shows an error when the month cannot be loaded", async () => {
    renderAt("/groups/77/attendance?month=2026-11");
    expect(await screen.findByRole("alert")).toHaveTextContent("We could not find what you were looking for.");
  });
});

describe("AttendancePage, phones", () => {
  beforeEach(() => {
    document.documentElement.style.setProperty("--breakpoint-narrow", "48rem");
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query === "(width < 48rem)",
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
  });

  it("opens today's session as a checklist and steps between sessions", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const nav = await screen.findByRole("navigation", { name: t("attendance.sessionNav") });
    expect(await within(nav).findByText("Mon, Nov 16")).toBeInTheDocument();

    const row = await screen.findByRole("checkbox", { name: "Nora Jurić" });
    fireEvent.click(row);
    await waitFor(() => expect(row).toBeChecked());
    expect(fetchMock).toHaveBeenCalledWith(
      "/groups/1/sessions/16/attendance/5",
      expect.anything(),
      expect.objectContaining({ method: "PUT" }),
    );

    fireEvent.click(within(nav).getByRole("button", { name: t("attendance.previousSession") }));
    expect(within(nav).getByText("Wed, Nov 11")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Leo Perić" })).toBeChecked();
  });

  it("counts who attended and keeps the count up to date", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    expect(await screen.findByText(t("attendance.count", { count: "0", total: "2" }))).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("checkbox", { name: "Nora Jurić" }));
    expect(await screen.findByText(t("attendance.count", { count: "1", total: "2" }))).toBeInTheDocument();
  });

  it("keeps a wrong tap corrected before the server answered the first", async () => {
    const answer = fetchMock.getMockImplementation();
    const sent: string[] = [];
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/groups/1/sessions/16/attendance/5") {
        sent.push(String(init?.method));
        await held;
      }
      return answer?.(path, schema, init);
    });
    renderAt("/groups/1/attendance?month=2026-11");
    const nora = await screen.findByRole("checkbox", { name: "Nora Jurić" });

    fireEvent.click(nora);
    await waitFor(() => expect(nora).toBeChecked());
    fireEvent.click(nora);
    await waitFor(() => expect(nora).not.toBeChecked());
    // The second waits for the first, so they cannot arrive in the wrong order.
    expect(sent).toEqual(["PUT"]);

    release();
    await waitFor(() => expect(sent).toEqual(["PUT", "DELETE"]));
    await waitFor(() => expect(attendance.members.find((item) => item.id === "5")?.attendedSessionIds).toEqual([]));
    expect(nora).not.toBeChecked();
  });

  it("says that ticks made without a connection are not saved yet", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const nora = await screen.findByRole("checkbox", { name: "Nora Jurić" });
    try {
      onlineManager.setOnline(false);
      fireEvent.click(nora);
      expect(await screen.findByText(t("attendance.offline"))).toBeInTheDocument();
      await waitFor(() => expect(nora).toBeChecked());
    } finally {
      onlineManager.setOnline(true);
    }
    await waitFor(() => expect(screen.queryByText(t("attendance.offline"))).not.toBeInTheDocument());
    expect(attendance.members.find((item) => item.id === "5")?.attendedSessionIds).toEqual(["16"]);
  });

  it("opens a member's subscription, payment, comment and New badge on request", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await screen.findByRole("checkbox", { name: "Nora Jurić" });
    expect(screen.getByText(t("attendance.summaryPaid", { subscription: "Kids 1x" }))).toBeInTheDocument();
    expect(screen.getByText("Injured knee")).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();

    const details = screen.getByRole("button", { name: t("attendance.detailsLabel", { name: "Nora Jurić" }) });
    fireEvent.click(details);
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.getByRole("button", { name: t("attendance.markNewLabel", { name: "Nora Jurić" }) })).toBeInTheDocument();
  });

  it("saves a comment being typed when the details are closed", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    const details = await screen.findByRole("button", { name: t("attendance.detailsLabel", { name: "Nora Jurić" }) });
    fireEvent.click(details);
    const comment = screen.getByRole("textbox", {
      name: t("attendance.commentLabel", { name: "Nora Jurić", month: "November 2026" }),
    });
    comment.focus();
    fireEvent.change(comment, { target: { value: "Left early" } });
    fireEvent.click(details);
    expect(await screen.findByText("Left early")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("keeps the page's actions behind one button", async () => {
    renderAt("/groups/1/attendance?month=2026-11");
    await screen.findByRole("checkbox", { name: "Nora Jurić" });
    expect(screen.queryByRole("button", { name: t("attendance.addSession") })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("common.more") }));
    expect(screen.getByRole("button", { name: t("attendance.addSession") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("attendance.addMember") })).toBeInTheDocument();
  });
});
