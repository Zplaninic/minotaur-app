// Whether --color-green-dark text reads better than --color-beige-10 text on a
// #rrggbb background, by the WCAG relative luminance of the color.
export const prefersDarkText = (hex: string): boolean => {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const [r = 0, g = 0, b = 0] = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // The luminance where both text colors have equal contrast.
  return luminance > 0.254;
};
