import type { Locale, Topic } from '@/lib/domain';

// NEWS CONFIG per language (NATIVE, FALLBACK and QUERIES below).
// Google News editions that exist natively. Anything else falls back to a
// broad edition in the player's language with the country in the query.
const NATIVE: Record<Locale, Record<string, string>> = {
  en: {
    US: 'en-US', GB: 'en-GB', IE: 'en-IE', CA: 'en-CA', AU: 'en-AU',
    NZ: 'en-NZ', IN: 'en-IN', PK: 'en-PK', NG: 'en-NG', ZA: 'en-ZA',
    KE: 'en-KE', GH: 'en-GH', UG: 'en-UG', TZ: 'en-TZ', ZW: 'en-ZW',
    SG: 'en-SG', MY: 'en-MY', PH: 'en-PH', BW: 'en-BW', NA: 'en-NA',
    ET: 'en-ET', IL: 'en-IL', BD: 'en-BD',
  },
  es: {
    ES: 'es', MX: 'es-419', AR: 'es-419', CO: 'es-419', CL: 'es-419',
    PE: 'es-419', VE: 'es-419', CU: 'es-419', US: 'es-419',
  },
};

// Broad edition used when a country has no native edition in the language,
// with the country added to the search instead.
const FALLBACK: Record<Locale, { hl: string; gl: string; ceid: string }> = {
  en: { hl: 'en-US', gl: 'US', ceid: 'US:en' },
  es: { hl: 'es-419', gl: 'MX', ceid: 'MX:es-419' },
};

export interface Edition {
  hl: string;
  gl: string;
  ceid: string;
  countryInQuery: boolean;
}

export function editionFor(locale: Locale, country: string): Edition {
  const hl = NATIVE[locale][country];
  if (hl) {
    return { hl, gl: country, ceid: `${country}:${hl}`, countryInQuery: false };
  }
  return { ...FALLBACK[locale], countryInQuery: true };
}

const QUERIES: Record<Locale, Record<Topic, string>> = {
  en: {
    politics: 'government OR parliament OR election',
    economy: 'economy OR inflation OR jobs',
    housing: 'housing OR rent OR mortgage',
    health: 'health OR hospital OR vaccine',
    immigration: 'immigration OR migrants OR asylum',
    climate: 'climate OR heatwave OR floods',
    technology: 'technology OR artificial intelligence OR smartphone',
    science: 'scientists OR study OR research',
    sports: 'football OR basketball OR tennis',
    celebrities: 'celebrity OR singer OR actor',
    crime: 'police OR crime OR court',
    education: 'schools OR university OR students',
    money: 'savings OR pensions OR crypto OR taxes',
    local: '',
  },
  es: {
    politics: 'Gobierno OR Congreso OR elecciones',
    economy: 'economía OR inflación OR empleo',
    housing: 'vivienda OR alquiler OR hipoteca',
    health: 'sanidad OR hospital OR vacuna',
    immigration: 'inmigración OR migrantes OR asilo',
    climate: 'clima OR ola de calor OR DANA OR inundaciones',
    technology: 'tecnología OR inteligencia artificial OR móvil',
    science: 'científicos OR estudio OR investigación',
    sports: 'fútbol OR baloncesto OR tenis',
    celebrities: 'famosos OR cantante OR actor',
    crime: 'policía OR detenido OR juicio',
    education: 'colegios OR universidad OR estudiantes',
    money: 'ahorro OR pensiones OR criptomonedas OR impuestos',
    local: '',
  },
};

export function queryFor(
  locale: Locale, topic: Topic, countryName: string, regionName?: string,
): string {
  const parts: string[] = [];
  if (topic === 'local') {
    parts.push(regionName || countryName);
  } else {
    parts.push(`(${QUERIES[locale][topic]})`);
  }
  return parts.join(' ');
}
