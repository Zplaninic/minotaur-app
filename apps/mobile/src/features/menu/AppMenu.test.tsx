import type { MeResponse } from "@repo/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api } from "../../api/client";
import { translate as t } from "../../lib/messages";
import { clearSessionToken } from "../../lib/sessionToken";
import { admin, Providers } from "../members/testUtils";
import { AppMenu } from "./AppMenu";

const mockPush = jest.fn();
const mockDismissAll = jest.fn();
let mockPathname = "/";

jest.mock("../../api/client", () => ({ api: { fetch: jest.fn() } }));
jest.mock("../../lib/sessionToken", () => ({ clearSessionToken: jest.fn(), saveSessionToken: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, dismissAll: mockDismissAll, canDismiss: () => mockPathname !== "/" }),
  usePathname: () => mockPathname,
}));

const fetchMock = jest.mocked(api.fetch);
let me: MeResponse;

const openMenu = async () => {
  await render(
    <Providers>
      <AppMenu />
    </Providers>,
  );
  await fireEvent.press(screen.getByRole("button", { name: t("menu.open") }));
  // The sections depend on the role, which arrives with the logged-in member.
  await screen.findByRole("link", { name: t("home.members") });
};

beforeEach(() => {
  mockPush.mockReset();
  mockDismissAll.mockReset();
  mockPathname = "/";
  me = admin;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path) => (path === "/me" ? me : undefined));
});

describe("AppMenu", () => {
  it("stays closed until the menu button is pressed", async () => {
    await render(
      <Providers>
        <AppMenu />
      </Providers>,
    );
    expect(screen.queryByRole("link", { name: t("menu.home") })).toBeNull();
  });

  it("lists every section for an admin and marks the current one", async () => {
    mockPathname = "/groups/2/attendance";
    await openMenu();
    expect(screen.getByRole("link", { name: t("menu.home") })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: t("home.subscriptions") })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: t("home.groups"), selected: true })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: t("home.members"), selected: false })).toBeOnTheScreen();
    expect(screen.getByText(t("home.loggedInAs", { name: "Zvonimir Admin" }))).toBeOnTheScreen();
  });

  it("hides the subscriptions from a trainer", async () => {
    me = { ...admin, role: "trainer" };
    await openMenu();
    expect(screen.queryByRole("link", { name: t("home.subscriptions") })).toBeNull();
  });

  it("opens a section from a deep screen on top of the start screen", async () => {
    mockPathname = "/groups/2/attendance";
    await openMenu();
    await fireEvent.press(screen.getByRole("link", { name: t("home.members") }));
    expect(mockDismissAll).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/members");
    expect(screen.queryByRole("link", { name: t("home.members") })).toBeNull();
  });

  it("goes back to the start screen without pushing it again", async () => {
    mockPathname = "/members/1";
    await openMenu();
    await fireEvent.press(screen.getByRole("link", { name: t("menu.home") }));
    expect(mockDismissAll).toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("opens the change password form for every role", async () => {
    me = { ...admin, role: "trainer" };
    await openMenu();
    await fireEvent.press(screen.getByRole("button", { name: t("menu.changePassword") }));
    expect(mockPush).toHaveBeenCalledWith("/account/password");
    expect(screen.queryByRole("link", { name: t("menu.home") })).toBeNull();
  });

  it("logs out and forgets the session token", async () => {
    await openMenu();
    await fireEvent.press(screen.getByRole("button", { name: t("home.logout") }));
    await waitFor(() => expect(clearSessionToken).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/auth/logout", expect.anything(), expect.anything());
  });
});
