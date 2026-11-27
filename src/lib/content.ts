import { getCollection, type CollectionEntry, type CollectionKey } from 'astro:content';

/**
 * The mount-or-sample resolver.
 *
 * Real content lives in private git submodules mounted at `src/content/blog` and
 * `src/content/projects`. Those directories are empty on a fresh clone, in a fork,
 * and in any PR build. When a mounted collection has no entries, the committed
 * samples stand in. Every rule about drafts and ordering lives here, once, so no
 * page has to remember them.
 *
 * `CONTENT_SOURCE=samples` overrides all of that and forces the placeholders, so the
 * fresh-clone rendering can be checked without unmounting anything. See `.env.example`.
 */

export type Post = CollectionEntry<'blog' | 'blogSample'>;
export type Project = CollectionEntry<'projects' | 'projectSample'>;
export type Exhibit = CollectionEntry<'exhibits'>;

export interface Tag {
  /** The label as written in frontmatter. */
  tag: string;
  /** URL-safe form used by `/blog/tags/[tag]`. */
  slug: string;
  count: number;
}

const cache = new Map<string, Promise<unknown[]>>();

/**
 * The off switch. `CONTENT_SOURCE=samples` (or `off`) ignores the mounts even when they
 * are populated; unset — the normal case — means "mounted content if there is any".
 * Build-time only: this is never read in the browser and never reaches the client bundle.
 */
const forceSamples = ['samples', 'off'].includes(
  (import.meta.env.CONTENT_SOURCE ?? '').trim().toLowerCase(),
);

/**
 * `getCollection` returns `[]` for an empty directory, which is the normal
 * uninitialised-submodule case, and logs "collection does not exist or is empty"
 * as it does — expected output on a fresh clone, not a failure. It throws only if
 * the directory is missing altogether, which happens when someone deletes a mount
 * instead of leaving it empty. Treat both as "no content here".
 *
 * Memoised so each collection is asked once per build, which also keeps that
 * warning to one line per empty mount.
 */
function safely<C extends CollectionKey>(collection: C) {
  const cached = cache.get(collection);
  if (cached) return cached as Promise<Awaited<ReturnType<typeof getCollection<C>>>>;

  const pending = getCollection(collection).catch(() => []);
  cache.set(collection, pending as Promise<unknown[]>);
  return pending;
}

/** Mounted content if there is any, otherwise the samples. */
async function resolve<M extends CollectionKey, S extends CollectionKey>(mounted: M, sample: S) {
  if (forceSamples) return await safely(sample);
  const real = await safely(mounted);
  return real.length > 0 ? real : await safely(sample);
}

/** Drafts are visible while writing and absent from production builds. */
function visible<T extends { data: { draft: boolean } }>(entries: T[]): T[] {
  return import.meta.env.PROD ? entries.filter((entry) => !entry.data.draft) : entries;
}

function byNewest(a: { data: { date: Date } }, b: { data: { date: Date } }): number {
  return b.data.date.valueOf() - a.data.date.valueOf();
}

export function tagSlug(tag: string): string {
  return tag
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function getPosts(): Promise<Post[]> {
  const posts = (await resolve('blog', 'blogSample')) as Post[];
  return visible(posts).sort(byNewest);
}

/** Blog: every post not marked research — including whatever an automation publishes. */
export async function getNews(): Promise<Post[]> {
  return (await getPosts()).filter((post) => post.data.kind === 'news');
}

/** Writing: curated long-form, marked `kind: research` in frontmatter. */
export async function getResearch(): Promise<Post[]> {
  return (await getPosts()).filter((post) => post.data.kind === 'research');
}

/**
 * App-relative URL of a post. The section follows `kind`, so a post moves between Blog
 * and Writing by changing one frontmatter line. Pass the result through `href()`.
 */
export function postPath(post: Post): string {
  return post.data.kind === 'research' ? `/writing/${post.id}` : `/blog/${post.id}`;
}

/** Whole minutes at 200 words a minute, never below one. Counted from the raw Markdown. */
export function readingMinutes(post: Post): number {
  const words = post.body?.split(/\s+/).filter(Boolean).length ?? 0;
  return Math.max(1, Math.round(words / 200));
}

/** Posts grouped by calendar year (UTC), newest year first, order within a year kept. */
export function groupByYear(posts: readonly Post[]): { year: number; posts: Post[] }[] {
  const years = new Map<number, Post[]>();
  for (const post of posts) {
    const year = post.data.date.getUTCFullYear();
    years.set(year, [...(years.get(year) ?? []), post]);
  }
  return [...years.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, entries]) => ({ year, posts: entries }));
}

export async function getProjects(): Promise<Project[]> {
  const projects = (await resolve('projects', 'projectSample')) as Project[];
  return visible(projects).sort(byNewest);
}

/** Featured first, then newest. Used by the home page and the projects grid. */
export async function getProjectsByPriority(): Promise<Project[]> {
  const projects = await getProjects();
  return projects.sort(
    (a, b) => Number(b.data.featured) - Number(a.data.featured) || byNewest(a, b),
  );
}

/** Tag counts, computed once here rather than in every page that shows a tag. */
export async function getAllTags(): Promise<Tag[]> {
  const posts = await getPosts();
  const counts = new Map<string, Tag>();
  for (const post of posts) {
    for (const label of post.data.tags) {
      const slug = tagSlug(label);
      if (!slug) continue;
      const existing = counts.get(slug);
      // First spelling seen wins, so `Tooling` and `tooling` do not split the page.
      if (existing) existing.count += 1;
      else counts.set(slug, { tag: label, slug, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function getPostsByTag(slug: string): Promise<Post[]> {
  const posts = await getPosts();
  return posts.filter((post) => post.data.tags.some((label) => tagSlug(label) === slug));
}

/**
 * True when either mount is empty and placeholders are standing in.
 * The UI may only surface this in dev — never build a production page around it.
 */
export async function usingSamples(): Promise<boolean> {
  if (forceSamples) return true;
  const [posts, projects] = await Promise.all([safely('blog'), safely('projects')]);
  return posts.length === 0 || projects.length === 0;
}

/**
 * Exhibits: HTML fragments (often reworked Claude artifacts) committed under
 * `src/exhibits/`, rendered in the site layout. Public by nature, so there is no private
 * mount and no sample swap.
 */
export async function getExhibits(): Promise<Exhibit[]> {
  return visible(await safely('exhibits')).sort(byNewest);
}

/** App-relative URL of an exhibit's page. Pass the result through `href()`. */
export function exhibitPath(exhibit: Exhibit): string {
  return `/exhibits/${exhibit.id}`;
}
