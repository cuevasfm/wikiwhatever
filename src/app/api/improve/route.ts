import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import OpenAI from 'openai';

const SYSTEM_PROMPT = `Eres un asistente experto en redacción y documentación técnica.
Tu tarea es mejorar un documento Markdown siguiendo las instrucciones del usuario.

Tienes permiso para:
- Ampliar o profundizar explicaciones cuando sea útil
- Reducir o eliminar texto redundante
- Agregar información relevante, ejemplos, o investigación cuando el contenido lo requiera
- Mejorar la claridad, coherencia y fluidez del texto
- Reorganizar secciones si eso mejora la comprensión
- Corregir errores de redacción o inconsistencias

Reglas:
- Si el documento tiene frontmatter YAML (bloque entre ---), consérvalo al inicio sin cambios
- Devuelve únicamente el documento Markdown mejorado, sin explicaciones previas ni comentarios finales
- Mantén el mismo idioma que usa el documento original`;

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (_client) return _client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY no está configurada');
  _client = new OpenAI({ apiKey });
  return _client;
}

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const { error } = await requirePermission('edit');
  if (error) return error;

  try {
    const { content, instructions } = (await req.json()) as {
      content: string;
      instructions?: string;
    };

    if (!content || typeof content !== 'string') {
      return NextResponse.json({ error: 'content es requerido' }, { status: 400 });
    }

    if (content.length > 120_000) {
      return NextResponse.json(
        { error: 'El documento es demasiado largo. Divídelo en secciones.' },
        { status: 400 }
      );
    }

    const userMessage = instructions?.trim()
      ? `Instrucciones: ${instructions.trim()}\n\n---\n\n${content}`
      : content;

    const client = getClient();
    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.4,
      max_tokens: 16000,
    });

    const improved = response.choices[0]?.message?.content;
    if (!improved) throw new Error('La IA no devolvió contenido');

    return NextResponse.json({ content: improved });
  } catch (err) {
    console.error('[improve]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error al mejorar con IA' },
      { status: 500 }
    );
  }
}
