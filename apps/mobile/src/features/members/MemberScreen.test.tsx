import type { MemberHistoryResponse } from "@repo/shared";
import { ApiError } from "@repo/shared/client";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { api } from "../../api/client";
import { translate as t } from "../../lib/messages";
import { MemberScreen } from "./MemberScreen";
import { admin, ana, Providers } from "./testUtils";

jest.mock("../../api/client", () => ({ api: { fetch: jest.fn() } }));
jest.mock("../../lib/sessionToken", () => ({ clearSessionToken: jest.fn(), saveSessionToken: jest.fn() }));

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

const fetchMock = jest.mocked(api.fetch);

const group = {
  id: "4",
  owner: { id: "2", name: "Petra", surname: "Kovač" },
  days: ["monday" as const],
  from: "17:00",
  to: "18:30",
  ageFrom: null,
  ageTo: null,
  archived: false,
};

const groupName = /^Monday · 5:00\sPM – 6:30\sPM · Petra Kovač$/;

let history: MemberHistoryResponse;
let online: boolean;

beforeEach(() => {
  mockPush.mockReset();
  online = true;
  history = {
    groups: [group],
    months: [
      {
        month: "2026-10",
        subscription: { id: "1", billing: "monthly", name: "Kids 2x", sessionsPerWeek: 2, price: 4500, days: null, discountPercent: 0, amount: 4500 },
        paid: false,
        paidAmount: null,
        waived: false,
        waivedReason: null,
        comment: "Borrowed shoes",
        groups: [{ group, sessions: 8, attended: 6 }],
      },
    ],
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path) => {
    if (path === "/me") {
      return admin;
    }
    if (!online) {
      throw new ApiError("NETWORK_ERROR", 0);
    }
    if (path === "/members/1") {
      return ana;
    }
    if (path === "/members/1/history") {
      return history;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

const renderScreen = () =>
  render(
    <Providers>
      <MemberScreen memberId="1" />
    </Providers>,
  );

describe("MemberScreen", () => {
  it("shows the member, their guardians, groups and months", async () => {
    await renderScreen();

    expect(await screen.findByRole("header", { name: "Ana Horvat" })).toBeOnTheScreen();
    expect(screen.getByText("Iva Horvat")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: groupName })).toBeOnTheScreen();
    expect(screen.getByText(t("member.months.attended", { attended: 6, sessions: 8 }))).toBeOnTheScreen();
    expect(screen.getByText(t("member.months.notPaid"))).toBeOnTheScreen();
    expect(screen.getByText(t("member.months.comment", { comment: "Borrowed shoes" }))).toBeOnTheScreen();
  });

  it("shows the New badge only on a member who is new to the club", async () => {
    await renderScreen();
    await screen.findByRole("header", { name: "Ana Horvat" });
    expect(screen.queryByText(t("member.newBadge"))).toBeNull();
  });

  it("calls a guardian, and opens the group and the edit form", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderScreen();

    await fireEvent.press(await screen.findByRole("link", { name: t("member.phoneLabel", { phone: "+385 91 123 4567" }) }));
    expect(openURL).toHaveBeenCalledWith("tel:+385 91 123 4567");

    await fireEvent.press(screen.getByRole("button", { name: groupName }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/groups/[id]", params: { id: "4" } });

    await fireEvent.press(screen.getByRole("button", { name: t("member.edit") }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/members/[id]/edit", params: { id: "1" } });
  });

  it("shows the empty states", async () => {
    history = { groups: [], months: [] };
    await renderScreen();
    expect(await screen.findByText(t("member.groupsEmpty"))).toBeOnTheScreen();
    expect(screen.getByText(t("member.months.empty"))).toBeOnTheScreen();
  });

  it("says when there is no connection and loads again on retry", async () => {
    online = false;
    await renderScreen();
    expect(await screen.findByText(t("members.offlineTitle"))).toBeOnTheScreen();

    online = true;
    await fireEvent.press(screen.getByRole("button", { name: t("common.retry") }));
    expect(await screen.findByRole("header", { name: "Ana Horvat" })).toBeOnTheScreen();
  });
});
