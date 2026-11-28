import { describe, expect, it } from 'vitest';
import { buildPrompt, responseSchema } from '@/lib/ai/prompt';
import { TECHNIQUES } from '@/lib/domain';

const request = {
  locale: 'es' as const,
  country: 'ES',
  countryName: 'Spain',
  regionName: 'Comunitat Valenciana',
  focusAge: '25-34' as const,
  topics: [
    { key: 'housing', label: 'Vivienda', count: 4, examples: ['El alquiler sube por noveno trimestre consecutivo en las grandes ciudades'] },
    { key: 'health', label: 'Salud', count: 3, examples: ['Los hospitales registran un aumento estacional de ingresos por gripe'] },
  ],
};

describe('buildPrompt', () => {
  const prompt = buildPrompt(request);

  it('asks for the total count, language variety, place and age focus', () => {
    expect(prompt).toContain('Write 7 fabricated news headlines');
    expect(prompt).toContain('Spanish as written by newspapers in Spain');
    expect(prompt).toContain('Comunitat Valenciana, Spain');
    expect(prompt).toContain('25 to 34');
  });

  it('includes every topic with its real examples', () => {
    expect(prompt).toContain('Topic "housing" (Vivienda): write 4');
    expect(prompt).toContain('El alquiler sube por noveno trimestre');
    expect(prompt).toContain('Topic "health" (Salud): write 3');
  });

  it('lists every technique and the safety rules', () => {
    for (const t of TECHNIQUES) expect(prompt).toContain(`- ${t}:`);
    expect(prompt).toContain('Never attribute invented statements');
    expect(prompt).toContain('do not name private companies');
    expect(prompt).toContain('do not involve minors');
  });
});

describe('responseSchema', () => {
  it('restricts topics, techniques and audiences to closed lists', () => {
    const schema = responseSchema(['housing', 'health']);
    const item = schema.properties.fakes.items.properties;
    expect(item.topic.enum).toEqual(['housing', 'health']);
    expect(item.technique.enum).toEqual([...TECHNIQUES]);
    expect(item.audience.enum).toContain('14-17');
    expect(schema.properties.fakes.items.required).toContain('mentions_real_person');
  });
});
