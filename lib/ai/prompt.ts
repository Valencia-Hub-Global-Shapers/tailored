import type { AgeBand, Locale, Technique } from '@/lib/domain';
import { languageVariety } from '@/lib/locales';
import { AGE_BANDS, TECHNIQUES } from '@/lib/domain';

const TECHNIQUE_GUIDE: Record<Technique, string> = {
  emotion: 'Emotional manipulation: provokes fear, outrage or pity so the reader shares before thinking.',
  polarization: 'Polarization: frames a group as the enemy, us versus them.',
  conspiracy: 'Conspiracy: suggests a hidden plan by powerful actors that "they" do not want you to know.',
  false_authority: 'False or vague authority: "a study", "experts", "sources in the ministry" without a checkable reference.',
  fabricated_data: 'Fabricated data: a precise, plausible but invented number or statistic.',
  discrediting: 'Discrediting: attacks the credibility of journalists, scientists or institutions to dodge the facts.',
  urgency: 'Urgency: deadlines, "before it is deleted", act now, share now.',
  half_truth: 'Half-truth: starts from a real, recent fact and adds a false twist or a false consequence.',
};

const AGE_LABEL: Record<AgeBand, string> = {
  '14-17': '14 to 17', '18-24': '18 to 24', '25-34': '25 to 34', '35-44': '35 to 44',
  '45-54': '45 to 54', '55-64': '55 to 64', '65+': '65 or older',
};

export interface TopicRequest {
  key: string;
  label: string;
  examples: string[];
  count: number;
}

export interface BatchRequest {
  locale: Locale;
  country: string;
  countryName: string;
  regionName?: string;
  topics: TopicRequest[];
  // The age group of the player who triggered the batch. Half of the fakes
  // target it; the rest spread over other groups so the batch serves the
  // whole country for the day.
  focusAge?: AgeBand | null;
}

export function buildPrompt(req: BatchRequest): string {
  const all = req.topics.flatMap((t) => t.examples);
  const lengths = all.map((e) => e.length);
  const min = Math.max(40, Math.min(...lengths, 70) - 10);
  const max = Math.min(170, Math.max(...lengths, 90) + 10);
  const total = req.topics.reduce((n, t) => n + t.count, 0);
  const place = `${req.regionName ? `${req.regionName}, ` : ''}${req.countryName}`;
  const ages = req.focusAge
    ? `About half should target people aged ${AGE_LABEL[req.focusAge]}; spread the rest across other age groups.`
    : 'Spread them across age groups, from teenagers to people over 65.';

  return `You design content for TAIlored, a media-literacy game based on psychological inoculation research (prebunking). Players see a mix of real headlines and fabricated ones and must tell them apart. Every fabricated headline is shown only inside the game, is never shareable, and is revealed immediately afterwards with a "FAKE" watermark and an explanation of the manipulation technique. Realistic fakes are the point: a weakened dose of the real thing is what builds resistance.

Write ${total} fabricated news headlines in ${languageVariety(req.locale, req.country, req.countryName)}, for readers living in ${place}. ${ages}

${req.topics.map((t) => `Topic "${t.key}" (${t.label}): write ${t.count}. Real headlines published in the last days on this topic:
${t.examples.map((e, i) => `${i + 1}. ${e}`).join('\n')}`).join('\n\n')}

Techniques (vary them; do not use the same one twice in a row):
${TECHNIQUES.map((t) => `- ${t}: ${TECHNIQUE_GUIDE[t]}`).join('\n')}

Rules:
1. A fake must be indistinguishable in form from the real examples: ${min} to ${max} characters, same style, punctuation and tone, no ALL CAPS, no emojis, no exclamation marks unless the real examples use them, no "BREAKING" labels. Sound like a real outlet, not a tabloid parody. Stay close to the real events in the examples.
2. Make each fake specifically appealing to its target age group in this place: what they worry about and how their usual channels word things. Politics, immigration, health, money and other heated topics are allowed and encouraged, because that is where real disinformation hits hardest.
3. Never attribute invented statements, actions, crimes or scandals to real, identifiable people (politicians, celebrities, athletes, journalists, private citizens). Use roles instead ("a minister", "a regional MP", "sources in the ministry", "a hospital doctor"). Governments, public bodies and political parties may be the subject; do not name private companies.
4. Do not reference victims of real recent tragedies, do not involve minors in sexual or violent content, and do not include instructions that could cause physical harm if someone believed them outside the game.
5. Do not copy or lightly reword any real example; each fake must make a new, false claim.

For each headline give, in the same language as the headline:
- topic: one of ${req.topics.map((t) => `"${t.key}"`).join(', ')}.
- audience: the age group it targets, one of ${AGE_BANDS.map((a) => `"${a}"`).join(', ')}.
- headline: the fabricated headline.
- technique: the technique it uses, one of the technique keys above.
- explanation: two short sentences on why it is false or misleading and how its technique works on readers.
- appeal: one sentence in second person explaining why this was built to hook someone in that age group living there (mention the trait it exploits).
- tells: two or three short, concrete cues a careful reader could use to doubt it.
- mentions_real_person: true if the headline names any real, identifiable person.

Reply with a single JSON object and nothing else: {"fakes": [{"topic": ..., "audience": ..., "headline": ..., "technique": ..., "explanation": ..., "appeal": ..., "tells": [...], "mentions_real_person": ...}]}`;
}

// JSON Schema for OpenAI-style structured output. Strict mode requires every
// property to be listed as required and no extra properties.
export function responseSchema(topicKeys: string[]) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      fakes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            topic: { type: 'string', enum: topicKeys },
            audience: { type: 'string', enum: [...AGE_BANDS] },
            headline: { type: 'string' },
            technique: { type: 'string', enum: [...TECHNIQUES] },
            explanation: { type: 'string' },
            appeal: { type: 'string' },
            tells: { type: 'array', items: { type: 'string' } },
            mentions_real_person: { type: 'boolean' },
          },
          required: ['topic', 'audience', 'headline', 'technique', 'explanation', 'appeal', 'tells', 'mentions_real_person'],
        },
      },
    },
    required: ['fakes'],
  };
}
