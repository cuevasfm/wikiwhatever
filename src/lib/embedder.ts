import OpenAI from 'openai';

const MODEL = 'text-embedding-3-small';
const BATCH_SIZE = 100; // keep well under the API limit of 2048

let _client: OpenAI | null = null;

function getClient(): OpenAI {
  if (_client) return _client;
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is not set in environment variables');
  _client = new OpenAI({ apiKey });
  return _client;
}

// Embeds an array of texts in batches and returns the vectors in the same order.
export async function embedTexts(texts: string[]): Promise<number[][]> {
  const client = getClient();
  const embeddings: number[][] = [];

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const response = await client.embeddings.create({
      model: MODEL,
      input: batch,
      encoding_format: 'float',
    });
    embeddings.push(...response.data.map((d) => d.embedding));
  }

  return embeddings;
}

export async function embedQuery(query: string): Promise<number[]> {
  const [embedding] = await embedTexts([query]);
  return embedding;
}
