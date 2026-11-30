import { describe, expect, it } from "vitest";
import { detectDelimiter, parseCsv, toCsv } from "./csv.js";

describe("detectDelimiter", () => {
  it("picks the delimiter the header uses most", () => {
    expect(detectDelimiter("Name\tSurname\tBirthday\nAna\tHorvat\t")).toBe("\t");
    expect(detectDelimiter("Name;Surname;Birthday\nAna;Horvat, Jr.;")).toBe(";");
    expect(detectDelimiter("Name,Surname\nAna,Horvat")).toBe(",");
  });

  it("falls back to a comma for a single column", () => {
    expect(detectDelimiter("Name\nAna")).toBe(",");
  });
});

describe("parseCsv", () => {
  it("splits records on any line break and drops the trailing one", () => {
    expect(parseCsv("a,b\r\nc,d\ne,f\r")).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "f"],
    ]);
  });

  it("keeps delimiters, line breaks and doubled quotes inside quoted fields", () => {
    expect(parseCsv('name;note\n"Horvat; Ana";"line 1\nline ""2"""')).toEqual([
      ["name", "note"],
      ["Horvat; Ana", 'line 1\nline "2"'],
    ]);
  });

  it("keeps empty fields and strips a byte order mark", () => {
    expect(parseCsv("﻿a\t\tc\n\t\t")).toEqual([
      ["a", "", "c"],
      ["", "", ""],
    ]);
  });

  it("returns no records for an empty file", () => {
    expect(parseCsv("")).toEqual([]);
  });
});

describe("toCsv", () => {
  it("writes semicolon-separated lines after a byte order mark", () => {
    expect(toCsv([["Name", "Surname"], ["Ana", "Babić"]])).toBe("\uFEFFName;Surname\r\nAna;Babić\r\n");
  });

  it("quotes cells with a semicolon, a quote or a line break", () => {
    expect(toCsv([["Horvat; Ana", 'line 1\nline "2"']])).toBe('\uFEFF"Horvat; Ana";"line 1\nline ""2"""\r\n');
  });

  it("reads back what it wrote", () => {
    const rows = [["Name", "Note"], ["Ana", 'said "hi"; left\nearly'], ["", ""]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it("turns cells a spreadsheet would run as a formula into text", () => {
    expect(toCsv([["=SUM(A1)", "@cmd", "+1+2", "-A1"]])).toBe("\uFEFF'=SUM(A1);'@cmd;'+1+2;'-A1\r\n");
  });

  it("leaves phone numbers and negative numbers as they are", () => {
    expect(toCsv([["+385 91 123 4567", "-12.5"]])).toBe("\uFEFF+385 91 123 4567;-12.5\r\n");
  });
});
