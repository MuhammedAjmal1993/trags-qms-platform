// The company's full legal name. Use these wherever the company is named (headers, footers, sign-in,
// generated documents). "TRAGS" stays as the short form inside product, department and site names.
export const COMPANY_NAME = 'Trading and Agency Services Limited Company W.L.L.';
export const COMPANY_NAME_UPPER = `${COMPANY_NAME.toUpperCase()} (TRAGS)`;

/** A stored site value that starts with the short company name ("TRAGS – Main Office"), shown with the full name. */
export const withCompanyName = (site: string | null | undefined) => String(site || '').replace(/^TRAGS(?=$|\s*[–—(-])/, COMPANY_NAME);

/** The Welder of the Month and Quality Performer award track starts in this year; earlier years are not shown. */
export const AWARD_FIRST_YEAR = 2025;
