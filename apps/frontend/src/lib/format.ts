import {
  formatCalendarDate as formatCalendarDateIn,
  formatDateTime as formatDateTimeIn,
  formatMonth as formatMonthIn,
  formatShortMonth as formatShortMonthIn,
  formatMoney as formatMoneyIn,
  formatPersonName as formatPersonNameIn,
  formatSessionDate as formatSessionDateIn,
  formatTimeOfDay as formatTimeOfDayIn,
} from "@repo/shared/client";
import { currentLanguage, i18n } from "./i18n";

// Someone whose personal data was erased has an empty name.
export const formatFirstName = (name: string): string => (name === "" ? i18n.t("person.erased") : name);

export const formatPersonName = (person: Parameters<typeof formatPersonNameIn>[0]): string =>
  person.name === "" ? formatFirstName("") : formatPersonNameIn(person);

export const formatCalendarDate = (isoDate: string): string => formatCalendarDateIn(isoDate, currentLanguage());

export const formatDateTime = (isoDateTime: string): string => formatDateTimeIn(isoDateTime, currentLanguage());

export const formatTimeOfDay = (time: string): string => formatTimeOfDayIn(time, currentLanguage());

export const formatSessionDate = (isoDate: string): string => formatSessionDateIn(isoDate, currentLanguage());

export const formatMonth = (month: string): string => formatMonthIn(month, currentLanguage());

export const formatShortMonth = (month: string): string => formatShortMonthIn(month, currentLanguage());

export const formatMoney = (cents: number): string => formatMoneyIn(cents, currentLanguage());

export const formatNumber = (value: number): string => new Intl.NumberFormat(currentLanguage()).format(value);

// A share from 0 to 1, as a whole percentage.
export const formatPercent = (share: number): string =>
  new Intl.NumberFormat(currentLanguage(), { style: "percent", maximumFractionDigits: 0 }).format(share);

// A plain number with two decimals and no grouping, for spreadsheet cells, e.g. "45.50".
export const formatDecimal = (value: number): string =>
  new Intl.NumberFormat(currentLanguage(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(value);

// An average rating with one decimal, e.g. "4.5".
export const formatRating = (value: number): string =>
  new Intl.NumberFormat(currentLanguage(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);

// A YYYY-MM-DD day in full, e.g. "Friday, 25 December 2026".
export const formatLongDate = (isoDate: string): string =>
  new Intl.DateTimeFormat(currentLanguage(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00.000Z`));
