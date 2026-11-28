import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchHeadlines } from '@/lib/news/rss';

const xml = `<rss><channel>
  <item><title>El Gobierno aprueba el plan de vivienda para jóvenes - El Diario</title>
    <link>https://example.org/1</link><pubDate>Sat, 28 Nov 2026 10:00:00 GMT</pubDate>
    <source url="https://example.org">El Diario</source></item>
  <item><title>El Gobierno aprueba el plan de vivienda para jóvenes - Otro Medio</title>
    <link>https://example.org/2</link><pubDate>Sat, 28 Nov 2026 11:00:00 GMT</pubDate>
    <source url="https://example.org">Otro Medio</source></item>
  <item><title>Corto - X</title><link>https://example.org/3</link>
    <source url="https://example.org">X</source></item>
</channel></rss>`;

afterEach(() => vi.unstubAllGlobals());

describe('fetchHeadlines', () => {
  it('strips the outlet suffix, removes duplicates and very short titles', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(xml, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const items = await fetchHeadlines({ locale: 'es', country: 'ES', topic: 'housing' });
    expect(items).toHaveLength(1);
    expect(items[0].headline).toBe('El Gobierno aprueba el plan de vivienda para jóvenes');
    expect(items[0].sourceName).toBe('El Diario');
    expect(items[0].publishedAt).toBe('2026-11-28T10:00:00.000Z');
  });

  it('asks Google News for the right edition and a recent window', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(xml, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchHeadlines({ locale: 'es', country: 'MX', topic: 'economy' });
    const url = decodeURIComponent(String(fetchMock.mock.calls[0][0]));
    expect(url).toContain('gl=MX');
    expect(url).toContain('ceid=MX:es-419');
    expect(url).toContain('when:3d');
  });

  it('fails loudly when the feed is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    await expect(fetchHeadlines({ locale: 'en', country: 'GB', topic: 'top' })).rejects.toThrow();
  });
});
