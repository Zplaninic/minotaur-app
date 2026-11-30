const DELIMITERS = ["\t", ";", ","] as const;

const BOM = "﻿";

// Spreadsheets export with tabs, semicolons (Croatian Excel) or commas: the
// one the header line uses most wins.
export const detectDelimiter = (text: string): string => {
  const header = text.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const counts = DELIMITERS.map((delimiter) => header.split(delimiter).length - 1);
  const best = Math.max(...counts);
  return best === 0 ? "," : (DELIMITERS[counts.indexOf(best)] ?? ",");
};

// RFC 4180 records: quoted fields may hold the delimiter, line breaks and "" for a quote.
export const parseCsv = (input: string, delimiter = detectDelimiter(input)): string[][] => {
  const text = input.startsWith(BOM) ? input.slice(BOM.length) : input;
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  let index = 0;

  const endField = (): void => {
    record.push(field);
    field = "";
  };
  const endRecord = (): void => {
    endField();
    records.push(record);
    record = [];
  };

  while (index < text.length) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 2;
        continue;
      }
      if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      index += 1;
      continue;
    }

    if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      endField();
    } else if (char === "\r" || char === "\n") {
      endRecord();
      if (char === "\r" && text[index + 1] === "\n") {
        index += 1;
      }
    } else {
      field += char;
    }
    index += 1;
  }

  // A file that ends with a line break has no record after it.
  if (field !== "" || record.length > 0) {
    endRecord();
  }
  return records;
};

// Semicolons and a byte order mark: Croatian Excel then opens the file with a
// double click, in columns and with č, ć, š, ž and đ intact.
const EXPORT_DELIMITER = ";";

// A "+" or "-" followed only by digits and punctuation is a phone number or
// a number, not a formula.
const PLAIN_SIGNED = /^[+-][\d\s()./-]*$/;

// Spreadsheets run a cell that starts with one of these as a formula. Names
// and comments are typed in by people, so such a cell gets a leading
// apostrophe, which makes it plain text.
const neutralizeFormula = (cell: string): string => {
  const first = cell[0];
  const formula =
    first === "=" ||
    first === "@" ||
    first === "\t" ||
    first === "\r" ||
    ((first === "+" || first === "-") && !PLAIN_SIGNED.test(cell));
  return formula ? `'${cell}` : cell;
};

const toCsvField = (cell: string): string => {
  const safe = neutralizeFormula(cell);
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

// Rows of cells as a CSV file for a spreadsheet; the first row is the header.
export const toCsv = (rows: readonly (readonly string[])[]): string =>
  BOM + rows.map((row) => row.map(toCsvField).join(EXPORT_DELIMITER) + "\r\n").join("");
