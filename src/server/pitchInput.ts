/**
 * Validation for what the studio sends. Everything is trimmed and length-capped;
 * control characters are stripped; the logo must be a small image data: URL.
 */

export interface PitchFields {
  company: string;
  hello: string;
  contact: string;
  role: string;
  jobUrl: string;
  years: number;
  logo: string;
}

const LOGO_MAX_CHARS = 300_000; // ≈ 220 KB file
const JOB_URL_MAX_CHARS = 500;
const LOGO_RE = /^data:image\/(svg\+xml|png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const SCENE_MAX_CHARS = 900_000; // ≈ 650 KB GIF
const GIF_B64_RE = /^R0lGOD[A-Za-z0-9+/]+=*$/; // base64 of "GIF8…"

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/**
 * The job posting link: "" when empty, the normalised https/http URL, or null when it
 * isn't a web link. A bare "careers.example.com/…" gets https:// in front.
 */
function jobLink(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "";
  let raw = value.trim();
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = "https://" + raw;
  try {
    const url = new URL(raw);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".")) return null;
    // URL keeps ' as is; encode it so the link is safe inside any HTML attribute.
    const href = url.href.replace(/'/g, "%27");
    return href.length <= JOB_URL_MAX_CHARS ? href : null;
  } catch {
    return null;
  }
}

/** Returns the cleaned fields, or an error message for the studio to show. */
export function parsePitchFields(body: unknown): PitchFields | string {
  if (typeof body !== "object" || body === null) return "Send the pitch as JSON.";
  const b = body as Record<string, unknown>;

  const company = text(b.company, 60);
  if (!company) return "Company name is required.";

  const yearsNumber = Number(b.years ?? 0);
  if (!Number.isInteger(yearsNumber) || yearsNumber < 0 || yearsNumber > 15) {
    return "Years must be a whole number from 1 to 15 (or empty).";
  }

  const logo = typeof b.logo === "string" ? b.logo.trim() : "";
  if (logo && (logo.length > LOGO_MAX_CHARS || !LOGO_RE.test(logo))) {
    return "The logo must be an SVG, PNG, JPEG or WebP under about 200 KB.";
  }

  const jobUrl = jobLink(b.jobUrl);
  if (jobUrl === null) return "The job link must be a web address, like https://careers.example.com/job/123.";

  return {
    company,
    hello: text(b.hello, 40),
    contact: text(b.contact, 40),
    role: text(b.role, 80),
    jobUrl,
    years: yearsNumber,
    logo,
  };
}

export function parseSceneGif(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const gif = (body as Record<string, unknown>).gif;
  if (typeof gif !== "string" || gif.length > SCENE_MAX_CHARS || !GIF_B64_RE.test(gif)) return null;
  return gif;
}
