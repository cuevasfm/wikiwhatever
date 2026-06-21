import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import { saveMdFile, savePdfAsMarkdown, extractZip } from '@/lib/vault-loader';
import { txtToMarkdown, htmlToMarkdown, docxToMarkdown, odtToMarkdown, epubToMarkdown, rtfToMarkdown } from '@/lib/document-converter';
import { logActivity } from '@/lib/db';

export async function POST(req: NextRequest) {
  const { error, session } = await requirePermission('upload');
  if (error) return error;

  try {
    const formData = await req.formData();
    const files = formData.getAll('files') as File[];
    const rawFolder = (formData.get('folder') as string | null)?.trim().replace(/^\/+|\/+$/g, '') ?? '';

    if (files.length === 0) return NextResponse.json({ error: 'No files provided' }, { status: 400 });

    const results: Array<{ path: string; isNew: boolean; hashChanged: boolean }> = [];

    for (const file of files) {
      const name = file.name;
      const lc = name.toLowerCase();
      if (lc.endsWith('.zip')) {
        results.push(...await extractZip(Buffer.from(await file.arrayBuffer())));
      } else if (lc.endsWith('.md')) {
        const relativePath = rawFolder ? `${rawFolder}/${name}` : name;
        results.push(saveMdFile(relativePath, await file.text()));
      } else if (lc.endsWith('.pdf')) {
        const mdName = name.replace(/\.pdf$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(await savePdfAsMarkdown(relativePath, Buffer.from(await file.arrayBuffer()), name));
      } else if (lc.endsWith('.txt')) {
        const mdName = name.replace(/\.txt$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, txtToMarkdown(await file.text(), name)));
      } else if (lc.endsWith('.html') || lc.endsWith('.htm')) {
        const mdName = name.replace(/\.html?$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, htmlToMarkdown(await file.text(), name)));
      } else if (lc.endsWith('.docx')) {
        const mdName = name.replace(/\.docx$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, await docxToMarkdown(Buffer.from(await file.arrayBuffer()), name)));
      } else if (lc.endsWith('.odt')) {
        const mdName = name.replace(/\.odt$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, await odtToMarkdown(Buffer.from(await file.arrayBuffer()), name)));
      } else if (lc.endsWith('.epub')) {
        const mdName = name.replace(/\.epub$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, await epubToMarkdown(Buffer.from(await file.arrayBuffer()), name)));
      } else if (lc.endsWith('.rtf')) {
        const mdName = name.replace(/\.rtf$/i, '.md');
        const relativePath = rawFolder ? `${rawFolder}/${mdName}` : mdName;
        results.push(saveMdFile(relativePath, rtfToMarkdown(await file.text(), name)));
      }
    }

    const newCount = results.filter((r) => r.isNew).length;
    const changedCount = results.filter((r) => !r.isNew && r.hashChanged).length;
    logActivity(session!.user.email!, 'upload', rawFolder || '/', { files: files.map((f) => f.name), new: newCount, changed: changedCount });

    return NextResponse.json({ success: true, total: results.length, new: newCount, changed: changedCount, unchanged: results.length - newCount - changedCount, needsEmbedding: newCount + changedCount > 0 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Upload failed' }, { status: 500 });
  }
}
