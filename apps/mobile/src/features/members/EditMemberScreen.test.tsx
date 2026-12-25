import { ApiError } from "@repo/shared/client";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { api } from "../../api/client";
import { translate as t } from "../../lib/messages";
import { EditMemberScreen } from "./EditMemberScreen";
import { admin, ana, Providers } from "./testUtils";

jest.mock("../../api/client", () => ({ api: { fetch: jest.fn() } }));
jest.mock("../../lib/sessionToken", () => ({ clearSessionToken: jest.fn(), saveSessionToken: jest.fn() }));

const mockBack = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));

jest.mock("@react-native-community/datetimepicker", () => {
  const { View } = jest.requireActual<typeof import("react-native")>("react-native");
  return { __esModule: true, default: View, DateTimePickerAndroid: { open: jest.fn() } };
});

const fetchMock = jest.mocked(api.fetch);

afterEach(() => {
  jest.restoreAllMocks();
});

// Presses one of the buttons of the last Alert.alert, by its text.
const pressAlertButton = async (text: string) => {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  await act(() => buttons.find((button) => button.text === text)?.onPress?.());
};


let online: boolean;
let putBody: unknown;

beforeEach(() => {
  mockBack.mockReset();
  online = true;
  putBody = undefined;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (path, _schema, init) => {
    if (!online) {
      throw new ApiError("NETWORK_ERROR");
    }
    if (path === "/me") {
      return admin;
    }
    if (path === "/members/1" && init?.method === "DELETE") {
      return undefined;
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
    if (path === "/members/1/new" && init?.method === "PUT") {
      putBody = JSON.parse(String(init.body));
      return undefined;
    }
    if (path === "/members/1" && init?.method === "PUT") {
      putBody = JSON.parse(String(init.body));
      return { ...ana, name: "Anamarija" };
    }
    if (path === "/members/1") {
      return ana;
    }
    throw new ApiError("NOT_FOUND", 404);
  });
});

const renderScreen = () =>
  render(
    <Providers>
      <EditMemberScreen memberId="1" />
    </Providers>,
  );

describe("EditMemberScreen", () => {
  it("fills in the member and saves the changes", async () => {
    await renderScreen();
    const name = await screen.findByDisplayValue("Ana");
    await fireEvent.changeText(name, "Anamarija");
    // The linked guardian's details are there to edit, with who else they show for.
    expect(await screen.findByText(t("memberForm.guardianShared", { names: "Luka Horvat" }))).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByDisplayValue("+385 91 123 4567"), "091 000 1111");
    await fireEvent.press(screen.getByRole("button", { name: t("memberForm.saveChanges") }));

    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(putBody).toEqual({
      name: "Anamarija",
      surname: "Horvat",
      birthday: "2014-03-12",
      guardians: [
        { kind: "existing", guardianId: "1", details: { name: "Iva", surname: "Horvat", phone: "091 000 1111" } },
      ],
    });
  });

  it("marks the member as new to the club at once", async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByRole("checkbox", { name: t("monthSubscriptionForm.new") }));
    await waitFor(() => expect(putBody).toEqual({ isNew: true }));
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("removes a guardian from the form only after confirming", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();
    const remove = await screen.findByRole("button", { name: t("memberForm.guardianRemove", { number: 1 }) });

    await fireEvent.press(remove);
    await pressAlertButton(t("common.cancel"));
    expect(screen.getByRole("button", { name: t("memberForm.guardianRemove", { number: 1 }) })).toBeOnTheScreen();

    await fireEvent.press(remove);
    expect(Alert.alert).toHaveBeenLastCalledWith(
      t("memberForm.guardianRemoveConfirmTitle", { number: 1 }),
      t("memberForm.guardianRemoveConfirmText"),
      expect.anything(),
    );
    await pressAlertButton(t("common.remove"));
    expect(screen.queryByRole("button", { name: t("memberForm.guardianRemove", { number: 1 }) })).not.toBeOnTheScreen();
  });

  it("shows the no-connection state with a retry button", async () => {
    online = false;
    await renderScreen();
    expect(await screen.findByText(t("memberForm.offlineTitle"))).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: t("common.retry") })).toBeOnTheScreen();
  });

  it("offers a trainer no delete button, only saving", async () => {
    const base = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/me" ? { ...admin, role: "trainer" } : base?.(path, schema, init),
    );
    await renderScreen();
    expect(await screen.findByRole("button", { name: t("memberForm.saveChanges") })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: t("memberForm.delete") })).toBeNull();
  });

  it("offers no delete button on the logged-in member's own form", async () => {
    const base = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) =>
      path === "/members/9" ? { ...ana, id: "9", user: { id: admin.userId, role: "admin" } } : base?.(path, schema, init),
    );
    await render(
      <Providers>
        <EditMemberScreen memberId="9" />
      </Providers>,
    );
    expect(await screen.findByRole("button", { name: t("memberForm.saveChanges") })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: t("memberForm.delete") })).toBeNull();
  });

  it("deletes the member after confirming and goes back", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: t("memberForm.delete") }));
    expect(Alert.alert).toHaveBeenCalledWith(
      t("memberForm.deleteConfirmTitle", { name: "Ana Horvat" }),
      t("memberForm.deleteConfirmText"),
      expect.anything(),
    );
    await pressAlertButton(t("common.delete"));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/members/1", expect.anything(), expect.objectContaining({ method: "DELETE" }));
    // The screen stays mounted here, as the router is mocked; wait for the mutation to settle.
    expect(await screen.findByRole("button", { name: t("memberForm.delete") })).toBeOnTheScreen();
  });

  it("shows why the member could not be deleted and stays", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/members/1" && init?.method === "DELETE") {
        throw new ApiError("NOT_FOUND", 404);
      }
      return fallback?.(path, schema, init);
    });
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: t("memberForm.delete") }));
    await pressAlertButton(t("common.delete"));
    expect(await screen.findByText(t("error.NOT_FOUND"))).toBeOnTheScreen();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("shows a login email that another account uses on the email field", async () => {
    const fallback = fetchMock.getMockImplementation();
    fetchMock.mockImplementation(async (path, schema, init) => {
      if (path === "/members/1" && init?.method === "PUT") {
        throw new ApiError("EMAIL_TAKEN", 409);
      }
      return fallback?.(path, schema, init);
    });
    await renderScreen();
    await screen.findByDisplayValue("Ana");
    // The member's own email comes before the guardian's.
    const [email] = screen.getAllByLabelText(new RegExp(`^${t("memberForm.email")}`));
    if (!email) {
      throw new Error("The form has no email field");
    }
    await fireEvent.changeText(email, "admin@example.com");
    await fireEvent.press(screen.getByRole("button", { name: t("memberForm.saveChanges") }));
    expect(await screen.findByText(t("memberForm.error.emailTaken"))).toBeOnTheScreen();
  });
});
