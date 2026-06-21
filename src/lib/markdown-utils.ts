import matter from 'gray-matter';

export interface ParsedDocument {
  content: string;
  frontmatter: Record<string, unknown>;
  title: string | null;
  tags: string[];
}

export function extractTags(frontmatter: Record<string, unknown>): string[] {
  const raw = frontmatter.tags;
  if (Array.isArray(raw)) {
    return raw.filter((t): t is string => typeof t === 'string').map(t => t.trim()).filter(Boolean);
  }
  if (typeof raw === 'string') return raw.trim() ? [raw.trim()] : [];
  return [];
}

export function parseDocument(raw: string, filePath: string): ParsedDocument {
  // gray-matter uses js-yaml internally. When the frontmatter contains
  // characters that break YAML syntax (e.g. unquoted colons in values,
  // which the AI sometimes generates), it throws "end of the stream or
  // a document separator is expected". We degrade gracefully so the save
  // operation always succeeds — the title falls back to the first heading
  // or the filename.
  let data: Record<string, unknown> = {};
  let content = raw;

  try {
    const parsed = matter(raw);
    data = parsed.data as Record<string, unknown>;
    content = parsed.content;
  } catch {
    // Strip the malformed frontmatter block so it doesn't appear as prose
    content = raw.replace(/^---[\s\S]*?---\s*/m, '');
  }

  const title =
    (data.title as string | undefined) ||
    extractFirstHeading(content) ||
    filePath.split('/').pop()?.replace(/\.md$/, '') ||
    null;

  return { content, frontmatter: data, title, tags: extractTags(data) };
}

function extractFirstHeading(content: string): string | null {
  const match = content.match(/^#{1,3}\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

// Transforms [[wikilinks]] into navigable links using the wiki:// scheme.
// [[Note|alias]] → [alias](wiki://Note)
// [[Note]]       → [Note](wiki://Note)
export function transformWikilinks(content: string): string {
  return content.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, alias?: string) => {
    const display = alias || target;
    return `[${display}](wiki://${encodeURIComponent(target.trim())})`;
  });
}

// Converts a heading string to an HTML-safe id (mirrors typical markdown-it behavior)
export function headingToId(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}
