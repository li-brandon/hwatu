import Anthropic from '@anthropic-ai/sdk';
import { DECK, MONTHS } from './gostop';

// shortcut: the API key ships inside the app bundle — fine for a personal Expo Go app,
// move the call behind your own server before sharing the app with anyone.
const client = new Anthropic({
  apiKey: process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY,
  dangerouslyAllowBrowser: true,
});

const catalog = DECK.map((c) => `${c.id}: ${MONTHS[c.month - 1]} — ${c.name}`).join('\n');

const SYSTEM = `You identify Korean Hwatu (Go-Stop) cards in photos.
Each card shows one of 12 months (flower) and is a bright (gwang, has a red circle with 光), an animal (yeol), a ribbon (tti), a double junk (ssangpi), or plain junk (pi).
Return every card you can see, using only ids from this catalog:
${catalog}

Rules:
- A month's two plain junk cards look alike: use pi1 for the first one you see and pi2 for the second.
- Each id at most once. Skip cards you cannot identify; never guess a card that is not visible.
- Some decks print extra bonus cards (e.g. "서비스" / bonus double-pi). Do not list them; mention them in notes.
- notes: one short sentence about anything uncertain (blurry, overlapping, cropped cards), or "" if none.`;

const SCHEMA = {
  type: 'object',
  properties: {
    cards: { type: 'array', items: { type: 'string', enum: DECK.map((c) => c.id) } },
    notes: { type: 'string' },
  },
  required: ['cards', 'notes'],
  additionalProperties: false,
} as const;

export interface Recognition {
  cards: string[];
  notes: string;
}

export async function recognizeCards(jpegBase64: string): Promise<Recognition> {
  if (!process.env.EXPO_PUBLIC_ANTHROPIC_API_KEY) {
    throw new Error('Set EXPO_PUBLIC_ANTHROPIC_API_KEY in .env and restart Expo.');
  }
  const res = await client.beta.messages.create({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // Low effort: this is perception, not reasoning, and the live camera wants speed.
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpegBase64 } },
        { type: 'text', text: 'Which Hwatu cards are in this photo?' },
      ],
    }],
  });
  if (res.stop_reason === 'refusal') throw new Error('The model declined to read this image.');
  const text = res.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No answer from the model.');
  const parsed = JSON.parse(text.text) as Recognition;
  const valid = new Set(DECK.map((c) => c.id));
  return { cards: [...new Set(parsed.cards.filter((id) => valid.has(id)))], notes: parsed.notes ?? '' };
}
