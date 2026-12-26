const DISMISSED_KEY = "minotaur.installHintDismissed";

export type Device = {
  userAgent: string;
  maxTouchPoints: number;
  // Opened from the home screen, not in a browser tab.
  standalone: boolean;
};

// iPadOS reports itself as a Mac; only the touch screen tells them apart.
const isAppleMobile = ({ userAgent, maxTouchPoints }: Device): boolean =>
  /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);

// iOS has no install prompt, so its users are told how to add the app themselves.
export const needsInstallHint = (device: Device): boolean => isAppleMobile(device) && !device.standalone;

export const currentDevice = (): Device => ({
  userAgent: navigator.userAgent,
  maxTouchPoints: navigator.maxTouchPoints,
  standalone:
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches) ||
    ("standalone" in navigator && navigator.standalone === true),
});

// Storage can be unavailable (private mode, blocked site data); the hint then
// comes back on the next visit.
export const readHintDismissed = (): boolean => {
  try {
    return localStorage.getItem(DISMISSED_KEY) === "true";
  } catch {
    return false;
  }
};

export const storeHintDismissed = (): void => {
  try {
    localStorage.setItem(DISMISSED_KEY, "true");
  } catch {
    // Dismissed only until the page is reloaded.
  }
};
