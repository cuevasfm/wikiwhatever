# Wiki Whatever

Personal wiki with semantic search over Obsidian vaults. Upload `.md` files or a full vault `.zip`, index them with OpenAI embeddings, and search in natural language.

## Requirements

- Node.js 20+
- An OpenAI API key (`text-embedding-3-small` model)

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
# Edit .env.local and add your OPENAI_API_KEY

# 3. Start the dev server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Usage

### Loading content

1. Drag and drop `.md` files or a vault `.zip` onto the upload zone in the sidebar.
2. When uploading a zip, the app strips the top-level folder and preserves the internal directory structure.
3. Files starting with `.` and non-markdown attachments (images, PDFs, etc.) are ignored automatically.

### Indexing for search

After uploading new or changed files, the app asks whether to run the embedding process:

- **Yes, index now** — sends each document through chunking and the OpenAI Embeddings API, then stores the vectors in the local SQLite database.
- **Skip** — files are available for navigation only; semantic search won't include them.

Only new or changed documents are re-embedded on subsequent runs (hash-based diffing).

### Searching

Type a natural language query in the search bar and press Enter. Results are ranked by cosine similarity and show the document name, matched section heading, and a text snippet. Clicking a result opens the document and scrolls to the matched section.

### Navigating

- The sidebar shows the full folder tree of your vault.
- Clicking a file opens it in the document viewer.
- `[[Wikilinks]]` in documents are rendered as navigable links within the wiki.

## Architecture

```
data/
  vault/        ← extracted markdown files (gitignored)
  wiki.db       ← SQLite: documents, chunks, embeddings (gitignored)

src/
  lib/
    db.ts             ← SQLite schema and queries
    vault-loader.ts   ← zip extraction, file tree, path safety
    markdown-utils.ts ← frontmatter parsing, [[wikilink]] transformation
    chunker.ts        ← splits docs into ~500-token overlapping chunks
    embedder.ts       ← OpenAI embeddings API (batched, 100 texts/call)
    indexer.ts        ← orchestrates hash diffing → chunk → embed → store
    searcher.ts       ← cosine similarity over in-memory vectors
  app/api/
    upload/     ← POST: ingest .md or .zip files
    files/      ← GET: file tree JSON
    file/       ← GET: file content (with wikilink transformation)
    embed/      ← POST: trigger indexing; GET: indexing status
    search/     ← GET: semantic search
```

## Notes

- Embeddings are stored as JSON blobs in SQLite. For vaults up to ~5k notes this is fast enough for personal use (<100 ms search latency after loading into memory).
- `OPENAI_API_KEY` is server-side only and never exposed to the browser.
- For very large zip uploads you may hit Node's default body limit. Split the vault into smaller zips if needed.
