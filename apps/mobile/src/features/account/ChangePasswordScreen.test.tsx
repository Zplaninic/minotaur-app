import { ApiError } from "@repo/shared/client";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { api } from "../../api/client";
import { translate as t } from "../../lib/messages";
import { Providers } from "../members/testUtils";
import { ChangePasswordScreen } from "./ChangePasswordScreen";

jest.mock("../../api/client", () => ({ api: { fetch: jest.fn() } }));
jest.mock("../../lib/sessionToken", () => ({ clearSessionToken: jest.fn(), saveSessionToken: jest.fn() }));

const fetchMock = jest.mocked(api.fetch);

const CURRENT = "my current password";
const NEW_PASSWORD = "a long enough password";

let sent: { path: string; method: string | undefined; body: unknown }[];
let wrongCurrent: boolean;

beforeEach(() => {
  sent = [];
  wrongCurrent = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    sent.push({ path, method: init?.method, body: JSON.parse(String(init?.body)) });
    if (wrongCurrent) {
      throw new ApiError("VALIDATION_ERROR", 400);
    }
    return undefined;
  });
});

const fillIn = async (current: string, next: string, again: string) => {
  await render(
    <Providers>
      <ChangePasswordScreen />
    </Providers>,
  );
  await fireEvent.changeText(screen.getByLabelText(t("passwordForm.current")), current);
  await fireEvent.changeText(screen.getByLabelText(t("passwordForm.new", { min: 12 })), next);
  await fireEvent.changeText(screen.getByLabelText(t("passwordForm.again")), again);
  await fireEvent.press(screen.getByRole("button", { name: t("passwordForm.submit") }));
};

describe("ChangePasswordScreen", () => {
  it("changes the password and sends only the current and new one", async () => {
    await fillIn(CURRENT, NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText(t("passwordForm.done"))).toBeOnTheScreen();
    expect(sent).toEqual([
      { path: "/me/password", method: "PUT", body: { currentPassword: CURRENT, newPassword: NEW_PASSWORD } },
    ]);
    expect(screen.getByLabelText(t("passwordForm.current"))).toHaveDisplayValue("");
  });

  it("shows field errors and sends nothing when the new passwords differ", async () => {
    await fillIn("", "short", "other");

    expect(await screen.findByText(t("passwordForm.error.currentPassword"))).toBeOnTheScreen();
    expect(screen.getByText(t("passwordForm.error.newPassword"))).toBeOnTheScreen();
    expect(screen.getByText(t("passwordForm.error.mismatch"))).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  it("shows a wrong current password next to its field", async () => {
    wrongCurrent = true;
    await fillIn("not my password", NEW_PASSWORD, NEW_PASSWORD);

    expect(await screen.findByText(t("passwordForm.error.wrongCurrent"))).toBeOnTheScreen();
  });
});
