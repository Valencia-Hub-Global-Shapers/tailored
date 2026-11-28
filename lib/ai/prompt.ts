import type { AgeBand, Locale, Technique } from '@/lib/domain';
import { TECHNIQUES } from '@/lib/domain';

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
  u18: 'under 18', '18-24': '18 to 24', '25-34': '25 to 34', '35-44': '35 to 44',
  '45-54': '45 to 54', '55-64': '55 to 64', '65+': '65 or older',
};

export interface PromptProfile {
  locale: Locale;
  country: string;
  countryName: string;
  regionName?: string;
  ageBand?: AgeBand | null;
  interests?: string[];
  sources?: string[];
}

function languageVariety(locale: Locale, country: string, countryName: string): string {
  if (locale === 'es') {
    return country === 'ES' ? 'Spanish as written by newspapers in Spain'
      : `Spanish as written by newspapers in ${countryName}`;
  }
  if (country === 'US') return 'American English as written by US newspapers';
  if (country === 'GB') return 'British English as written by UK newspapers';
  return `English as written by English-language newspapers covering ${countryName}`;
}

export function buildPrompt(opts: {
  profile: PromptProfile;
  topicLabel: string;
  examples: string[];
  count: number;
}): string {
  const p = opts.profile;
  const audience: string[] = [];
  if (p.ageBand) audience.push(`Age: ${AGE_LABEL[p.ageBand]}.`);
  audience.push(`Lives in: ${p.regionName ? `${p.regionName}, ` : ''}${p.countryName}.`);
  if (p.interests?.length) audience.push(`Cares about: ${p.interests.join(', ')}.`);
  if (p.sources?.length) audience.push(`Usually gets news from: ${p.sources.join(', ')}.`);

  const lengths = opts.examples.map((e) => e.length);
  const min = Math.max(40, Math.min(...lengths, 70) - 10);
  const max = Math.min(170, Math.max(...lengths, 90) + 10);

  return `You design content for TAIlored, a media-literacy game based on psychological inoculation research (prebunking). Players see a mix of real headlines and fabricated ones and must tell them apart. Every fabricated headline is shown only inside the game, is never shareable, and is revealed immediately afterwards with a "FAKE" watermark and an explanation of the manipulation technique. Realistic fakes are the point: a weakened dose of the real thing is what builds resistance.

Write ${opts.count} fabricated news headlines about "${opts.topicLabel}" in ${languageVariety(p.locale, p.country, p.countryName)}.

The player they target:
${audience.join('\n')}

Real headlines published in the last days for this player (match their style, length, punctuation and tone exactly, and use them to stay close to real current events):
${opts.examples.map((e, i) => `${i + 1}. ${e}`).join('\n')}

Techniques (use a different one for each headline when possible):
${TECHNIQUES.map((t) => `- ${t}: ${TECHNIQUE_GUIDE[t]}`).join('\n')}

Rules:
1. A fake must be indistinguishable in form from the real examples: ${min} to ${max} characters, no ALL CAPS, no emojis, no exclamation marks unless the real examples use them, no "BREAKING" labels. Sound like a real outlet, not like a tabloid parody.
2. Make it believable and specifically appealing to this player: their age group, place, interests and the way their usual channels word things. Politics, immigration, health, money and other heated topics are allowed and encouraged when they fit, because that is where real disinformation hits hardest.
3. Never attribute invented statements, actions, crimes or scandals to real, identifiable people (politicians, celebrities, athletes, journalists, private citizens). Use roles instead ("a minister", "a regional MP", "sources in the ministry", "a hospital doctor"). Governments, public bodies and political parties may be the subject; do not name private companies.
4. Do not reference victims of real recent tragedies, do not involve minors in sexual or violent content, and do not include instructions that could cause physical harm if someone believed them outside the game.
5. Do not copy or lightly reword any real example; each fake must make a new, false claim.

For each headline also write, in the same language as the headline:
- explanation: two short sentences on why it is false or misleading and how its technique works on readers.
- appeal: one sentence in second person explaining why this was built to hook this specific player (mention the trait it exploits).
- tells: two or three short, concrete cues a careful reader could use to doubt it.
- mentions_real_person: true if the headline names any real, identifiable person.`;
}

export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    fakes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          headline: { type: 'STRING' },
          technique: { type: 'STRING', enum: [...TECHNIQUES] },
          explanation: { type: 'STRING' },
          appeal: { type: 'STRING' },
          tells: { type: 'ARRAY', items: { type: 'STRING' } },
          mentions_real_person: { type: 'BOOLEAN' },
        },
        required: ['headline', 'technique', 'explanation', 'appeal', 'tells', 'mentions_real_person'],
      },
    },
  },
  required: ['fakes'],
};
