import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth-helpers';
import OpenAI from 'openai';

// The prompt enforces that EVERY word of the original is preserved.
// The model only adds markdown structure — nothing is removed or paraphrased.
const SYSTEM_PROMPT = `Eres un experto en estructura de documentos Markdown.
Tu única tarea es dar formato al texto que recibes, SIN modificar ni eliminar su contenido.

Reglas absolutas:
- Conserva TODAS y cada una de las palabras del texto original, sin excepción
- NO resumas, NO parafrasees, NO elimines ni una oración, NO agregues información nueva
- SOLO agrega estructura Markdown: encabezados (#, ##, ###), párrafos bien separados, listas (- o 1.), **negrita** o *cursiva* cuando sea natural, bloques de código (\`\`\`) para fragmentos técnicos o comandos
- Identifica secciones temáticas en el texto y asígnales un encabezado descriptivo tomado del propio contenido
- Si el documento empieza con frontmatter YAML (bloque entre ---), consérvalo exactamente igual al inicio
- Devuelve únicamente el Markdown formateado. Sin explicaciones, sin prefacio, sin comentarios al final`;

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
    const { content } = (await req.json()) as { content: string };

    if (!content || typeof content !== 'string') {
      return NextResponse.json({ error: 'content es requerido' }, { status: 400 });
    }

    if (content.length > 120_000) {
      return NextResponse.json(
        { error: 'El documento es demasiado largo para formatear de una vez. Divídelo en secciones.' },
        { status: 400 }
      );
    }

    const client = getClient();

    const response = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content },
      ],
      temperature: 0.1, // low temperature → faithful, deterministic formatting
      max_tokens: 16000,
    });

    const formatted = response.choices[0]?.message?.content;
    if (!formatted) throw new Error('La IA no devolvió contenido');

    return NextResponse.json({ content: formatted });
  } catch (err) {
    console.error('[format]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error al formatear con IA' },
      { status: 500 }
    );
  }
}
