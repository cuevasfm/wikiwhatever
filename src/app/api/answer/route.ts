import { NextRequest } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import OpenAI from 'openai';
import type { SearchResult } from '@/types';

const SYSTEM_PROMPT = `Eres un asistente que ayuda a encontrar y entender información en documentación técnica personal.
Se te proporcionan fragmentos relevantes de documentos como contexto.

Reglas:
- Responde de forma directa y concisa basándote ÚNICAMENTE en los fragmentos proporcionados
- Al mencionar información de un documento, cita el nombre del archivo entre corchetes, ej: [Kaulen-Frontend-Tecnico]
- Si los fragmentos no son suficientes para responder con seguridad, dilo claramente
- No inventes ni supongas información que no esté en los fragmentos
- Responde en el mismo idioma que la pregunta
- Máximo 4-5 oraciones; ve directo al punto`;

let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (_client) return _client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY no está configurada');
  _client = new OpenAI({ apiKey });
  return _client;
}

function buildContext(chunks: SearchResult[]): string {
  return chunks
    .map((c, i) => {
      const doc = c.document_path.split('/').pop()?.replace(/\.md$/, '') ?? c.document_path;
      const section = c.heading ? ` › ${c.heading}` : '';
      const body = c.text.replace(/^##[^\n]+\n\n/, '').slice(0, 400);
      return `[${i + 1}] ${doc}${section}\n${body}`;
    })
    .join('\n\n---\n\n');
}

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const { error } = await requirePermission('view');
  if (error) return new Response('Unauthorized', { status: 401 });

  try {
    const { query, chunks } = (await req.json()) as {
      query: string;
      chunks: SearchResult[];
    };

    if (!query || !chunks?.length) {
      return new Response('query y chunks son requeridos', { status: 400 });
    }

    const context = buildContext(chunks.slice(0, 6));
    const userMessage = `Pregunta: ${query}\n\nFragmentos relevantes:\n${context}`;

    const stream = await getClient().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.2,
      max_tokens: 400,
      stream: true,
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const text = chunk.choices[0]?.delta?.content ?? '';
            if (text) controller.enqueue(encoder.encode(text));
          }
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  } catch (err) {
    console.error('[answer]', err);
    return new Response(
      err instanceof Error ? err.message : 'Error al generar respuesta',
      { status: 500 }
    );
  }
}
