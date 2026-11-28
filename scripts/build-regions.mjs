// Builds lib/geo/regions.json: first-level regions for the countries where a
// regional leaderboard makes sense. Run with `npm run regions`.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const iso = require('iso-3166-2');

// Hand-curated where the ISO data mixes levels or uses outdated names.
const MANUAL = {
  ES: {
    'ES-AN': 'Andalucía', 'ES-AR': 'Aragón', 'ES-AS': 'Asturias',
    'ES-IB': 'Illes Balears', 'ES-CN': 'Canarias', 'ES-CB': 'Cantabria',
    'ES-CL': 'Castilla y León', 'ES-CM': 'Castilla-La Mancha',
    'ES-CT': 'Catalunya', 'ES-VC': 'Comunitat Valenciana',
    'ES-EX': 'Extremadura', 'ES-GA': 'Galicia', 'ES-MD': 'Madrid',
    'ES-MC': 'Murcia', 'ES-NC': 'Navarra', 'ES-PV': 'País Vasco',
    'ES-RI': 'La Rioja', 'ES-CE': 'Ceuta', 'ES-ML': 'Melilla',
  },
  GB: {
    'GB-ENG': 'England', 'GB-SCT': 'Scotland', 'GB-WLS': 'Wales',
    'GB-NIR': 'Northern Ireland',
  },
  FR: {
    'FR-ARA': 'Auvergne-Rhône-Alpes', 'FR-BFC': 'Bourgogne-Franche-Comté',
    'FR-BRE': 'Bretagne', 'FR-CVL': 'Centre-Val de Loire', 'FR-COR': 'Corse',
    'FR-GES': 'Grand Est', 'FR-HDF': 'Hauts-de-France',
    'FR-IDF': 'Île-de-France', 'FR-NOR': 'Normandie',
    'FR-NAQ': 'Nouvelle-Aquitaine', 'FR-OCC': 'Occitanie',
    'FR-PDL': 'Pays de la Loire', 'FR-PAC': "Provence-Alpes-Côte d'Azur",
  },
  PE: {
    'PE-AMA': 'Amazonas', 'PE-ANC': 'Áncash', 'PE-APU': 'Apurímac',
    'PE-ARE': 'Arequipa', 'PE-AYA': 'Ayacucho', 'PE-CAJ': 'Cajamarca',
    'PE-CAL': 'Callao', 'PE-CUS': 'Cusco', 'PE-HUV': 'Huancavelica',
    'PE-HUC': 'Huánuco', 'PE-ICA': 'Ica', 'PE-JUN': 'Junín',
    'PE-LAL': 'La Libertad', 'PE-LAM': 'Lambayeque', 'PE-LIM': 'Lima',
    'PE-LOR': 'Loreto', 'PE-MDD': 'Madre de Dios', 'PE-MOQ': 'Moquegua',
    'PE-PAS': 'Pasco', 'PE-PIU': 'Piura', 'PE-PUN': 'Puno',
    'PE-SAM': 'San Martín', 'PE-TAC': 'Tacna', 'PE-TUM': 'Tumbes',
    'PE-UCA': 'Ucayali',
  },
};

// Countries taken from the ISO data, filtered to first-level types.
const FROM_ISO = {
  US: ['State', 'District'],
  MX: ['State', 'Federal District'],
  AR: ['Province', 'City'],
  CO: ['Department', 'Capital district'],
  CL: ['Region'],
  EC: ['Province'],
  UY: ['Department'],
  VE: ['State', 'Capital district'],
  BR: ['State', 'Federal district'],
  DE: ['Länder'],
  IT: ['Region'],
  CA: ['Province', 'Territory'],
  AU: ['State', 'Territory'],
  IN: ['State', 'Union territory'],
};

const out = {};
for (const [country, regions] of Object.entries(MANUAL)) {
  out[country] = regions;
}
for (const [country, types] of Object.entries(FROM_ISO)) {
  const sub = iso.country(country).sub;
  const regions = {};
  for (const [code, info] of Object.entries(sub)) {
    if (types.includes(info.type)) {
      regions[code] = info.name.replace(/\*$/, '');
    }
  }
  out[country] = regions;
}
for (const country of Object.keys(out)) {
  out[country] = Object.fromEntries(
    Object.entries(out[country]).sort((a, b) => a[1].localeCompare(b[1])),
  );
}
writeFileSync(
  new URL('../lib/geo/regions.json', import.meta.url),
  JSON.stringify(out, null, 0) + '\n',
);

const countries = Object.keys(iso.data).filter((c) => /^[A-Z]{2}$/.test(c));
writeFileSync(
  new URL('../lib/geo/countries.json', import.meta.url),
  JSON.stringify(countries.sort()) + '\n',
);
console.log(`regions for ${Object.keys(out).length} countries, ${countries.length} countries`);
