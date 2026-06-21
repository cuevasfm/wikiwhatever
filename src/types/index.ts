export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
}

export interface Document {
  id: number;
  path: string;
  hash: string;
  title: string | null;
  indexed_at: string | null;
}

export interface Chunk {
  id: number;
  document_id: number;
  chunk_index: number;
  heading: string | null;
  text: string;
}

export interface SearchResult {
  chunk_id: number;
  document_path: string;
  heading: string | null;
  text: string;
  score: number;
}

export interface IndexResult {
  total: number;
  indexed: number;
  skipped: number;
  errors: string[];
}

export interface UploadResult {
  success: boolean;
  total: number;
  new: number;
  changed: number;
  unchanged: number;
  needsEmbedding: boolean;
}
