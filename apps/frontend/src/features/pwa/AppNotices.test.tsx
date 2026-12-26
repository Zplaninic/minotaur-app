import { fireEvent, render, screen } from "@testing-library/react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { translate as t } from "../../lib/messages";
import { AppNotices } from "./AppNotices";

vi.mock("virtual:pwa-register/react", () => ({ useRegisterSW: vi.fn() }));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";

const updateServiceWorker = vi.fn(async () => undefined);
const registerWith = (needRefresh: boolean) =>
  vi.mocked(useRegisterSW).mockReturnValue({
    needRefresh: [needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  });

beforeEach(() => {
  updateServiceWorker.mockClear();
  registerWith(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppNotices", () => {
  it("shows nothing on a desktop browser with the current version", () => {
    const { container } = render(<AppNotices />);
    expect(container).toHaveTextContent("");
  });

  it("offers to reload when a new version is ready", () => {
    registerWith(true);
    render(<AppNotices />);
    expect(screen.getByText(t("pwa.updateReady"))).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("pwa.reload") }));
    expect(updateServiceWorker).toHaveBeenCalled();
  });

  it("tells iPhone users how to install, until they dismiss it", () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: IPHONE, maxTouchPoints: 5 });
    const { unmount } = render(<AppNotices />);
    fireEvent.click(screen.getByRole("button", { name: t("pwa.dismiss") }));
    expect(screen.queryByText(t("pwa.installHint"))).not.toBeInTheDocument();

    unmount();
    render(<AppNotices />);
    expect(screen.queryByText(t("pwa.installHint"))).not.toBeInTheDocument();
  });
});
