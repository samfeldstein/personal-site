const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const YEAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** "2026-10" as "Oct 2026". */
export const monthLabel = (yearMonth) => `${MONTHS[Number(yearMonth.slice(5)) - 1]} ${yearMonth.slice(0, 4)}`;

/** The calendar year of an instant in a time zone (builds run in UTC). */
export const yearIn = (instant, timeZone) => new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(instant);
