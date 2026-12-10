import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { Redis } from "@upstash/redis";

/**
 * Pitch deck data: one record per company Dinesh pitches to.
 *
 * Kept OUT of the public repo on purpose (which companies he's applying to is
 * private). Same two backends as the guestbook:
 *  - PRODUCTION: the Upstash Redis / Vercel KV store (KV_REST_API_* or
 *    UPSTASH_REDIS_REST_*), keys prefixed "pitch:".
 *  - LOCAL DEV: <project>/.data/pitch.json (git-ignored).
 *
 * Slugs are "<company>-<8 random chars>", so deck links can't be guessed.
 */

export interface Pitch {
  /** URL slug: dineshg.xyz/pitch/<slug>. Random suffix, never reused. */
  slug: string;
  company: string;
  /** Slide 1 says "Hello, <hello>!". Empty = the company name. */
  hello: string;
  /** Who the email greets, e.g. "Ma’am" or "Priya". Empty = "Hello,". */
  contact: string;
  /** Slide 2 and the email: "I’m interested in the <role> role". Empty = "the open role". */
  role: string;
  /** The job posting (http/https). Slide 2 and the email link the role to it. Older pitches lack it. */
  jobUrl?: string;
  /** Years the job post asks for. 0 = no experience slide. */
  years: number;
  /** Logo as a data: URL (svg/png/jpeg/webp). Empty = name carved on the temple. */
  logo: string;
  /** True when a personalised header animation is stored for the email. */
  hasScene: boolean;
  createdAt: string;
  updatedAt: string;
}

const ITEM = (slug: string) => `pitch:item:${slug}`;
const SCENE = (slug: string) => `pitch:scene:${slug}`;
const SLUGS = "pitch:slugs";
const LOGIN = (ip: string) => `pitch:login:${ip}`;

/** Failed-or-not login attempts allowed per IP per window. */
export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_SECONDS = 15 * 60;

function makeRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    return new Redis({ url, token });
  } catch {
    return null;
  }
}

const redis = makeRedis();

/* ---------------------------------------------------------------- */
/* Local file backend (dev only)                                     */
/* ---------------------------------------------------------------- */

interface FileShape {
  items: Record<string, Pitch>;
  scenes: Record<string, string>;
}

const FILE = path.join(process.cwd(), ".data", "pitch.json");
const localLogins = new Map<string, { count: number; until: number }>();

function readFileStore(): FileShape {
  try {
    const parsed = JSON.parse(readFileSync(FILE, "utf8")) as Partial<FileShape>;
    return { items: parsed.items ?? {}, scenes: parsed.scenes ?? {} };
  } catch {
    return { items: {}, scenes: {} };
  }
}

/** On Vercel the file fallback can't persist anything, so say clearly what's missing. */
function requireKvOnVercel() {
  if (process.env.VERCEL) {
    throw new Error(
      "Pitch storage isn't connected. In Vercel, open this project's Storage tab, connect an Upstash Redis (KV) store, then redeploy.",
    );
  }
}

function writeFileStore(data: FileShape) {
  requireKvOnVercel();
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(data));
}

/* ---------------------------------------------------------------- */
/* Public API                                                        */
/* ---------------------------------------------------------------- */

function isPitch(value: unknown): value is Pitch {
  if (typeof value !== "object" || value === null) return false;
  const p = value as Record<string, unknown>;
  return typeof p.slug === "string" && typeof p.company === "string";
}

export async function getPitch(slug: string): Promise<Pitch | null> {
  if (redis) {
    const value = await redis.get<Pitch>(ITEM(slug));
    return isPitch(value) ? value : null;
  }
  return readFileStore().items[slug] ?? null;
}

/** Newest first. */
export async function listPitches(): Promise<Pitch[]> {
  let items: Pitch[];
  if (redis) {
    const slugs = await redis.smembers(SLUGS);
    if (slugs.length === 0) return [];
    const values = await redis.mget<Pitch[]>(...slugs.map(ITEM));
    items = values.filter(isPitch);
  } else {
    requireKvOnVercel();
    items = Object.values(readFileStore().items);
  }
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function savePitch(pitch: Pitch): Promise<void> {
  if (redis) {
    await redis.set(ITEM(pitch.slug), pitch);
    await redis.sadd(SLUGS, pitch.slug);
    return;
  }
  const data = readFileStore();
  data.items[pitch.slug] = pitch;
  writeFileStore(data);
}

export async function deletePitch(slug: string): Promise<void> {
  if (redis) {
    await redis.del(ITEM(slug), SCENE(slug));
    await redis.srem(SLUGS, slug);
    return;
  }
  const data = readFileStore();
  delete data.items[slug];
  delete data.scenes[slug];
  writeFileStore(data);
}

/** The email's header animation for this pitch, base64-encoded GIF. */
export async function getScene(slug: string): Promise<string | null> {
  if (redis) return (await redis.get<string>(SCENE(slug))) ?? null;
  return readFileStore().scenes[slug] ?? null;
}

export async function saveScene(slug: string, gifBase64: string): Promise<void> {
  if (redis) {
    await redis.set(SCENE(slug), gifBase64);
    return;
  }
  const data = readFileStore();
  data.scenes[slug] = gifBase64;
  writeFileStore(data);
}

/** A fresh, unused slug: "<company>-<8 random chars>". */
export async function newSlug(company: string): Promise<string> {
  const base =
    company
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || "pitch";
  const alphabet = "abcdefghijkmnpqrstuvwxyz23456789"; // no look-alikes (l, o, 0, 1)
  for (let attempt = 0; attempt < 5; attempt++) {
    const bytes = randomBytes(8);
    const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    const slug = `${base}-${code}`;
    if (!(await getPitch(slug))) return slug;
  }
  throw new Error("Could not allocate a slug");
}

/**
 * Counts a login attempt for this IP and returns how many it has made in the
 * current window. Call resetLogins() after a successful login.
 */
export async function countLogin(ip: string): Promise<number> {
  if (redis) {
    const count = await redis.incr(LOGIN(ip));
    if (count === 1) await redis.expire(LOGIN(ip), LOGIN_WINDOW_SECONDS);
    return count;
  }
  const now = Date.now();
  const entry = localLogins.get(ip);
  const next =
    entry && entry.until > now
      ? { count: entry.count + 1, until: entry.until }
      : { count: 1, until: now + LOGIN_WINDOW_SECONDS * 1000 };
  localLogins.set(ip, next);
  return next.count;
}

export async function resetLogins(ip: string): Promise<void> {
  if (redis) await redis.del(LOGIN(ip));
  else localLogins.delete(ip);
}
