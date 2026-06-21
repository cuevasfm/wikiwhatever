import { getAllChunksWithPath, searchBM25 } from './db';
import { embedQuery } from './embedder';
import type { SearchResult } from '@/types';

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot   += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Constante estándar de RRF — amortigua la diferencia entre rangos cercanos al top.
const RRF_K = 60;

/**
 * Búsqueda híbrida BM25 + semántica con Reciprocal Rank Fusion.
 *
 * Ambas búsquedas corren en paralelo. Sus rankings se fusionan mediante RRF:
 *   score(d) = 1/(K + rank_semantic) + 1/(K + rank_bm25)
 *
 * BM25 favorece coincidencias exactas de términos (nombres, código, siglas).
 * La búsqueda semántica captura similitud conceptual aunque las palabras difieran.
 */
export async function search(query: string, topN = 10): Promise<SearchResult[]> {
  const candidateN = Math.min(topN * 3, 60);

  // BM25 (síncrono) y embedding (async) corren en paralelo
  const [queryVec, bm25Results, allChunks] = await Promise.all([
    embedQuery(query),
    Promise.resolve(searchBM25(query, candidateN)),
    Promise.resolve(getAllChunksWithPath()),
  ]);

  if (!allChunks.length) return [];

  // Ranking semántico sobre todos los chunks (cosine similarity)
  const semanticResults = allChunks
    .map(c => ({
      chunk_id:      c.id,
      document_path: c.document_path,
      heading:       c.heading,
      text:          c.text,
      score:         cosineSimilarity(queryVec, JSON.parse(c.embedding) as number[]),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, candidateN);

  // Si BM25 no devuelve resultados (query muy corta, sin coincidencias, o error de sintaxis),
  // usar solo el ranking semántico.
  if (!bm25Results.length) return semanticResults.slice(0, topN);

  // Mapas de ranking: chunk_id → posición (1 = mejor)
  const semRank  = new Map(semanticResults.map((r, i) => [r.chunk_id, i + 1]));
  const bm25Rank = new Map(bm25Results.map((r, i) => [r.chunk_id, i + 1]));

  // Lookup de metadatos: semántica primero (ya tiene el campo `score` calculado)
  const dataMap = new Map<number, SearchResult>();
  for (const r of semanticResults) dataMap.set(r.chunk_id, r);
  for (const r of bm25Results) {
    if (!dataMap.has(r.chunk_id)) {
      dataMap.set(r.chunk_id, {
        chunk_id:      r.chunk_id,
        document_path: r.document_path,
        heading:       r.heading,
        text:          r.text,
        score:         0,
      });
    }
  }

  // Fusión RRF sobre la unión de ambos conjuntos
  const allIds = new Set([...semRank.keys(), ...bm25Rank.keys()]);
  return [...allIds]
    .map(id => ({
      ...dataMap.get(id)!,
      score:
        (semRank.has(id)  ? 1 / (RRF_K + semRank.get(id)!)  : 0) +
        (bm25Rank.has(id) ? 1 / (RRF_K + bm25Rank.get(id)!) : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}
