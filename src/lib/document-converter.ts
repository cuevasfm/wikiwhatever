import path from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const mammoth = require('mammoth') as {
  convertToMarkdown: (input: { buffer: Buffer }) => Promise<{ value: string; messages: unknown[] }>;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { NodeHtmlMarkdown } = require('node-html-markdown') as {
  NodeHtmlMarkdown: { translate: (html: string) => string };
};

function frontmatter(fields: Record<string, string | number>): string {
  const lines = Object.entries(fields).map(([k, v]) => `${k}: "${String(v).replace(/"/g, "'")}"`);
  return `---\n${lines.join('\n')}\n---`;
}

function baseName(filename: string): string {
  return path.basename(filename, path.extname(filename));
}

export function txtToMarkdown(text: string, filename: string): string {
  const title = baseName(filename);
  const fm = frontmatter({ title, source_type: 'txt', original_filename: filename });
  return `${fm}\n\n# ${title}\n\n${text.trim()}`;
}

export function htmlToMarkdown(html: string, filename: string): string {
  const title = baseName(filename);
  const md = NodeHtmlMarkdown.translate(html);
  const fm = frontmatter({ title, source_type: 'html', original_filename: filename });
  return `${fm}\n\n${md.trim()}`;
}

export async function docxToMarkdown(buffer: Buffer, filename: string): Promise<string> {
  const title = baseName(filename);
  const { value } = await mammoth.convertToMarkdown({ buffer });
  const fm = frontmatter({ title, source_type: 'docx', original_filename: filename });
  return `${fm}\n\n# ${title}\n\n${value.trim()}`;
}

export async function odtToMarkdown(buffer: Buffer, filename: string): Promise<string> {
  // ODT is a ZIP containing content.xml with ODF XML
  const unzipper = await import('unzipper');
  const title = baseName(filename);

  let xmlText = '';
  try {
    const dir = await unzipper.Open.buffer(buffer);
    const contentFile = dir.files.find((f) => f.path === 'content.xml');
    if (contentFile) {
      xmlText = (await contentFile.buffer()).toString('utf8');
    }
  } catch {
    xmlText = '';
  }

  // Strip ODF XML tags and extract text (avoid 's' flag for ES2018 compat)
  const text = xmlText
    .replace(/<text:h[^>]*>([^<]*)<\/text:h>/g, (_, t) => `\n\n## ${stripTags(t)}\n\n`)
    .replace(/<text:p[^>]*>([^<]*)<\/text:p>/g, (_, t) => `\n${stripTags(t)}`)
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const fm = frontmatter({ title, source_type: 'odt', original_filename: filename });
  return `${fm}\n\n# ${title}\n\n${text || '(sin contenido extraíble)'}`;
}

export async function epubToMarkdown(buffer: Buffer, filename: string): Promise<string> {
  const unzipper = await import('unzipper');
  const title = baseName(filename);

  const htmlParts: string[] = [];
  try {
    const dir = await unzipper.Open.buffer(buffer);
    // EPUB content files are XHTML inside OEBPS/ or similar
    const htmlFiles = dir.files
      .filter((f) => (f.path.endsWith('.html') || f.path.endsWith('.xhtml')) && !f.path.includes('toc'))
      .sort((a, b) => a.path.localeCompare(b.path));

    for (const f of htmlFiles) {
      const html = (await f.buffer()).toString('utf8');
      const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
      htmlParts.push(NodeHtmlMarkdown.translate(body));
    }
  } catch {
    // ignore parse errors
  }

  const content = htmlParts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
  const fm = frontmatter({ title, source_type: 'epub', original_filename: filename });
  return `${fm}\n\n# ${title}\n\n${content || '(sin contenido extraíble)'}`;
}

export function rtfToMarkdown(text: string, filename: string): string {
  const title = baseName(filename);
  // Strip RTF control words and braces, keep plain text
  const plain = text
    .replace(/\{\\[^}]*\}/g, '')          // remove control groups
    .replace(/\\[a-z]+\d*\s?/gi, ' ')     // remove control words
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const fm = frontmatter({ title, source_type: 'rtf', original_filename: filename });
  return `${fm}\n\n# ${title}\n\n${plain || '(sin contenido extraíble)'}`;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, '').trim();
}
