import { toCsv } from "@repo/shared/client";

// Saves rows as a CSV file through the browser's download; the first row is the header.
export const downloadCsv = (fileName: string, rows: readonly (readonly string[])[]): void => {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
};
