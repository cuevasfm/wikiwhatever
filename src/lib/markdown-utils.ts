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

// Builds a clean, human-readable excerpt from markdown body text — used for
// link previews (Open Graph / Twitter cards). Strips markdown syntax, skips
// headings and code blocks, and truncates at a word boundary.
export function markdownToExcerpt(content: string, maxLen = 200): string {
  let text = content
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')   // frontmatter, por si quedara
    .replace(/```[\s\S]*?```/g, ' ')                   // bloques de código
    .replace(/`([^`]+)`/g, '$1')                       // código en línea
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')             // imágenes
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, a) => a || t) // wikilinks
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')           // enlaces markdown
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')                // marcadores de encabezado
    .replace(/^\s{0,3}>\s?/gm, '')                     // citas
    .replace(/^\s{0,3}([-*+]|\d+\.)\s+/gm, '')         // viñetas y listas
    .replace(/^\s{0,3}([-*_]\s?){3,}\s*$/gm, ' ')      // líneas horizontales
    .replace(/[*_~]{1,3}/g, '')                        // énfasis
    .replace(/\|/g, ' ')                               // tablas
    .replace(/\s+/g, ' ')                              // colapsar espacios
    .trim();

  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd() + '…';
}
