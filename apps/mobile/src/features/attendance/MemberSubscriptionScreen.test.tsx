import { MAX_MONTH_COMMENT_LENGTH, type GroupAttendanceResponse, type SubscriptionResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api } from "../../api/client";
import { translate as t } from "../../lib/messages";
import { Linking } from "react-native";
import { ana, iva, Providers } from "../members/testUtils";
import { MemberSubscriptionScreen } from "./MemberSubscriptionScreen";

jest.mock("../../api/client", () => ({ api: { fetch: jest.fn() } }));
jest.mock("../../lib/sessionToken", () => ({ clearSessionToken: jest.fn(), saveSessionToken: jest.fn() }));

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: mockBack }) }));

const fetchMock = jest.mocked(api.fetch);

const subscription = (id: string, name: string, price: number): SubscriptionResponse => ({
  id,
  name,
  billing: "monthly",
  sessionsPerWeek: Number(id),
  price,
  createdAt: "2026-11-01T17:00:00.000Z",
  updatedAt: "2026-11-01T17:00:00.000Z",
});

const attendance: GroupAttendanceResponse = {
  sessions: [{ id: "11", date: "2026-11-11" }],
  members: [
    {
      id: "4",
      name: "Leo",
      surname: "Perić",
      attendedSessionIds: [],
      subscription: { id: "1", billing: "monthly", name: "Kids 1x", sessionsPerWeek: 1, price: 3000, days: null, discountPercent: 0, amount: 3000 },
      paid: false,
      paidAmount: null,
      waived: false,
      comment: null,
      isNew: false,
    },
  ],
};

let sentBody: unknown;
let offline: boolean;
let paidMonth: boolean;
let withoutSubscription: boolean;
let savedComment: string | null;
let role: "admin" | "trainer" | "child";
let isNewMember: boolean;

beforeEach(() => {
  mockBack.mockReset();
  mockPush.mockReset();
  sentBody = undefined;
  offline = false;
  paidMonth = false;
  withoutSubscription = false;
  savedComment = null;
  role = "admin";
  isNewMember = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (offline) {
      throw new ApiError("NETWORK_ERROR");
    }
    if (path === "/me") {
      return { memberId: "9", name: "Test", surname: "Admin", email: "admin@example.com", role };
    }
    if (path === "/members/4") {
      return { ...ana, id: "4", name: "Leo", surname: "Perić", guardians: [iva] };
    }
    if (path === "/members/4/new" && init?.method === "PUT") {
      sentBody = JSON.parse(String(init.body));
      isNewMember = (sentBody as { isNew: boolean }).isNew;
      return undefined;
    }
    if (path === "/groups/1/attendance?month=2026-11") {
      return {
        ...attendance,
        members: attendance.members.map((member) => ({
          ...member,
          paid: paidMonth,
          subscription: withoutSubscription ? null : member.subscription,
          comment: savedComment,
          isNew: isNewMember,
        })),
      };
    }
    if (path === "/groups/1/months/2026-11/members/4/paid" && init?.method === "PUT") {
      sentBody = JSON.parse(String(init.body));
      return undefined;
    }
    if (path === "/groups/1/months/2026-11/members/4/comment" && init?.method === "PUT") {
      sentBody = JSON.parse(String(init.body));
      savedComment = (sentBody as { comment: string | null }).comment;
      return undefined;
    }
    if (path === "/subscriptions") {
      return { items: [subscription("1", "Kids 1x", 3000), subscription("2", "Kids 2x", 4500)] };
    }
    if (path === "/groups/1/months/2026-11/members/4/subscription" && init?.method === "PUT") {
      if (paidMonth) {
        throw new ApiError("CONFLICT", 409);
      }
      sentBody = JSON.parse(String(init.body));
      return undefined;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderScreen = (memberId = "4") =>
  render(
    <Providers>
      <MemberSubscriptionScreen groupId="1" month="2026-11" memberId={memberId} />
    </Providers>,
  );

afterEach(() => {
  jest.restoreAllMocks();
});

describe("MemberSubscriptionScreen", () => {
  it("offers the guardian's phone number and the member's page", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue();
    await renderScreen();
    await fireEvent.press(await screen.findByRole("link", { name: t("contact.call", { name: "Iva Horvat" }) }));
    expect(openURL).toHaveBeenCalledWith("tel:+385 91 123 4567");

    await fireEvent.press(screen.getByRole("button", { name: t("contact.openMember") }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/members/[id]", params: { id: "4" } });
  });

  it("marks the current subscription and saves a new one", async () => {
    await renderScreen();
    expect(await screen.findByText("Leo Perić in November 2026")).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Kids 1x · €30.00" })).toBeChecked();

    await fireEvent.press(screen.getByRole("radio", { name: "Kids 2x · €45.00" }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(sentBody).toEqual({ subscriptionId: "2" });
  });

  it("clears the subscription", async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByRole("radio", { name: t("attendance.noSubscription") }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(sentBody).toEqual({ subscriptionId: null });
  });

  it("marks the month paid and stays on the screen", async () => {
    await renderScreen();
    const box = await screen.findByRole("checkbox", { name: t("monthSubscriptionForm.paid") });
    expect(box).not.toBeChecked();

    await fireEvent.press(box);

    await waitFor(() => expect(sentBody).toEqual({ paid: true }));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("explains that a paid month keeps its subscription", async () => {
    paidMonth = true;
    await renderScreen();
    await fireEvent.press(await screen.findByRole("radio", { name: t("attendance.noSubscription") }));

    expect(await screen.findByText(t("monthSubscriptionForm.paidKeepsSubscription"))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("does not mark a month without a subscription paid", async () => {
    withoutSubscription = true;
    await renderScreen();
    await fireEvent.press(await screen.findByRole("checkbox", { name: t("monthSubscriptionForm.paid") }));

    expect(screen.getByText(t("monthSubscriptionForm.paidNeedsSubscription"))).toBeOnTheScreen();
    expect(sentBody).toBeUndefined();
  });

  it("marks the member as new and removes it again", async () => {
    await renderScreen();
    const box = await screen.findByRole("checkbox", { name: t("monthSubscriptionForm.new") });
    expect(box).not.toBeChecked();

    await fireEvent.press(box);
    await waitFor(() => expect(sentBody).toEqual({ isNew: true }));
    await waitFor(() => expect(box).toBeChecked());

    await fireEvent.press(box);
    await waitFor(() => expect(sentBody).toEqual({ isNew: false }));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("does not offer the New box to someone who cannot edit members", async () => {
    role = "child";
    await renderScreen();
    expect(await screen.findByText("Leo Perić in November 2026")).toBeOnTheScreen();
    expect(screen.queryByRole("checkbox", { name: t("monthSubscriptionForm.new") })).toBeNull();
  });

  it("saves a comment for the month and stays on the screen", async () => {
    await renderScreen();
    const field = await screen.findByLabelText(t("monthCommentForm.label"));
    const save = screen.getByRole("button", { name: t("monthCommentForm.save") });
    expect(save).toBeDisabled();

    await fireEvent.changeText(field, " Injured knee ");
    await fireEvent.press(save);

    await waitFor(() => expect(sentBody).toEqual({ comment: "Injured knee" }));
    expect(await screen.findByText(t("monthCommentForm.saved"))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("does not save a comment that is too long", async () => {
    await renderScreen();
    await fireEvent.changeText(
      await screen.findByLabelText(t("monthCommentForm.label")),
      "a".repeat(MAX_MONTH_COMMENT_LENGTH + 1),
    );
    await fireEvent.press(screen.getByRole("button", { name: t("monthCommentForm.save") }));

    expect(
      screen.getByText(t("monthCommentForm.error.tooLong", { max: MAX_MONTH_COMMENT_LENGTH })),
    ).toBeOnTheScreen();
    expect(sentBody).toBeUndefined();
  });

  it("says when the member is not on the month's roster", async () => {
    await renderScreen("99");
    expect(await screen.findByText("We could not find what you were looking for.")).toBeOnTheScreen();
  });

  it("shows the no-connection state with a retry button", async () => {
    offline = true;
    await renderScreen();
    expect(await screen.findByText(t("monthSubscriptionForm.offlineTitle"))).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: t("common.retry") })).toBeOnTheScreen();
  });
});
