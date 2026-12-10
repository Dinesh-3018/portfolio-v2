/**
 * Companies that get a personalised pitch deck at dineshg.xyz/pitch/<slug>.
 *
 * This file is the "database": every entry is pre-built into a static page at
 * deploy time (see src/app/pitch/[slug]/route.ts), so pages are served from the
 * CDN with no cold start. Slugs that aren't listed here return a 404.
 *
 * To add a company: add an entry below (slug = lowercase, letters/digits/dashes),
 * drop its logo in public/pitch/logos/ if you have one, then commit and push.
 */
export type PitchCompany = {
  /** Company name. Shown on the temple when there's no logo, and in "Meanwhile, at <company> HQ…". */
  company: string;
  /** Slide 1 reads "Hello, <hello>!". Defaults to the company name. E.g. "Ma’am", "Sir", "Priya". */
  hello?: string;
  /** Slide 2 reads "The <role> role caught my eye." Leave out to skip the line. */
  role?: string;
  /** Years the job post asks for. Leave out to hide the experience slide. */
  years?: number;
  /** Logo path under /public, e.g. "/pitch/logos/acme.svg". Wide wordmarks sit on a plaque. */
  logo?: string;
};

export const PITCH: Record<string, PitchCompany> = {
  // The generic version ("Hello there!", no company): dineshg.xyz/pitch/hello
  hello: { company: "" },

  hcltech: {
    company: "HCLTech",
    years: 5,
    logo: "/pitch/logos/hcltech.svg",
  },
};
