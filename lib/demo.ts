import { LOCALES, type Locale, type Technique, type Topic } from '@/lib/domain';

// Bundled pool used only when no GEMINI_API_KEY is configured, so the game
// runs end to end in local development. The UI flags every demo session.
// "Real" demo headlines are illustrative, not verified reporting.
export interface DemoItem {
  locale: Locale;
  kind: 'real' | 'fake';
  topic: Topic;
  headline: string;
  sourceName?: string;
  sourceUrl?: string;
  verify?: string;
  technique?: Technique;
  explanation?: string;
  appeal?: string;
  tells?: string[];
}

const realEn: [Topic, string][] = [
  ['housing', 'Average rents rise for the ninth consecutive quarter as supply stays tight'],
  ['economy', 'Central bank holds interest rates and signals caution on further cuts'],
  ['health', 'Hospitals report seasonal rise in flu admissions ahead of winter'],
  ['climate', 'Weather service issues heat warning as temperatures reach seasonal highs'],
  ['technology', 'Regulators open consultation on how AI tools should label generated content'],
  ['education', 'University applications fall slightly as tuition costs weigh on students'],
  ['politics', 'Parliament debates draft budget with vote expected later this month'],
  ['sports', 'Home side seals late comeback to stay in contention for the title'],
  ['money', 'Energy bills expected to ease slightly from January, consumer group says'],
  ['science', 'Researchers map how microplastics travel through river systems'],
  ['crime', 'Police warn of rise in phone scams impersonating bank staff'],
  ['immigration', 'Government publishes annual migration figures showing modest decline'],
];

const realEs: [Topic, string][] = [
  ['housing', 'El precio del alquiler sube por noveno trimestre consecutivo ante la falta de oferta'],
  ['economy', 'El Banco Central mantiene los tipos de interés y pide prudencia ante nuevos recortes'],
  ['health', 'Los hospitales registran un aumento estacional de ingresos por gripe'],
  ['climate', 'Aviso amarillo por calor en el litoral con máximas por encima de lo habitual'],
  ['technology', 'Bruselas abre una consulta sobre cómo etiquetar el contenido generado por IA'],
  ['education', 'Las matrículas universitarias bajan ligeramente por el coste de la vivienda'],
  ['politics', 'El Congreso debate el proyecto de presupuestos con la votación prevista este mes'],
  ['sports', 'El equipo local remonta en el descuento y sigue en la pelea por la liga'],
  ['money', 'La factura de la luz bajará ligeramente en enero, según las asociaciones de consumidores'],
  ['science', 'Un estudio traza cómo viajan los microplásticos por los ríos'],
  ['crime', 'La Policía alerta de un aumento de las estafas telefónicas que suplantan a bancos'],
  ['immigration', 'El Gobierno publica las cifras anuales de migración, que muestran un ligero descenso'],
];

type Fake = [Topic, Technique, string, string, string, string[]];

const fakeEn: Fake[] = [
  ['housing', 'fabricated_data',
    'Landlords to gain right to raise rent by 23% mid-contract under new housing rules',
    'No such rule exists. The very precise figure makes the claim feel official and checkable, which lowers our guard.',
    'You follow housing news and are in the age group most likely to rent, so a sudden rent hike is a direct threat to you.',
    ['Oddly exact percentage with no named law', 'No date or bill number', 'Would be front-page news everywhere']],
  ['health', 'false_authority',
    'Doctors quietly advised to stop recommending winter booster for over-50s, leaked memo shows',
    'There is no memo. "Doctors" and "leaked" borrow authority without naming anyone you could check.',
    'Health topics hook you, and a secret change aimed at your age group feels personal and urgent.',
    ['Unnamed "doctors" and an unseen memo', '"Quietly" implies a cover-up', 'No health authority quoted']],
  ['economy', 'urgency',
    'Banks given until Friday to freeze savings accounts above 50,000 under emergency plan',
    'Invented. The deadline pushes you to act or share before checking, a classic urgency trigger.',
    'You care about money and savings; a looming deadline on your own account is designed to bypass reflection.',
    ['Short deadline with no official source', 'Vague "emergency plan"', 'Would trigger regulator statements']],
  ['politics', 'polarization',
    'Government plans to strip voting rights from citizens who miss two elections in a row',
    'Fabricated. It frames the government as acting against ordinary people to make you angry at "them".',
    'You follow politics, so an attack on a basic right is built to provoke outrage and sharing.',
    ['Extreme claim, no bill or minister named', 'Clashes with constitutional rules', 'Not reported by any outlet']],
  ['technology', 'conspiracy',
    'Phone makers confirm new update lets microphones record conversations for ad targeting',
    'False. It plays on an existing fear and suggests a hidden plan by powerful companies.',
    'You are interested in tech and probably use your phone for news, so the threat lives in your pocket.',
    ['"Confirm" without saying who', 'Confirms a popular suspicion too neatly', 'No technical detail']],
  ['climate', 'half_truth',
    'Heat warning extended after scientists find local water supply unsafe in high temperatures',
    'The heat warning part sounds real; the unsafe water is invented and attached to it to borrow credibility.',
    'Weather alerts are everyday news for you, which makes the false add-on easy to swallow.',
    ['Real-sounding first half, alarming second half', 'No water authority named', 'No advice on what to do']],
  ['education', 'emotion',
    'Students left in tears as universities cancel exams after mass AI cheating scandal',
    'Fabricated. Tears and scandal are emotional hooks that make the story feel vivid and true.',
    'As someone interested in education, a story about students suffering targets empathy over judgment.',
    ['Which universities? None named', 'Emotional wording over facts', '"Mass" scandal with no numbers']],
  ['crime', 'discrediting',
    'Police chiefs admit crime figures were rewritten to hide rise in street robberies',
    'There is no admission. Undermining official data makes every later correction look like part of the lie.',
    'If you follow crime news, distrust of official figures makes you more likely to believe alternatives.',
    ['"Admit" with no named official', 'Attacks the data itself', 'No independent audit cited']],
];

const fakeEs: Fake[] = [
  ['housing', 'fabricated_data',
    'Los caseros podrán subir un 23% el alquiler a mitad de contrato con la nueva ley de vivienda',
    'Esa norma no existe. La cifra tan exacta da apariencia de dato oficial y baja la guardia.',
    'Sigues la actualidad de vivienda y estás en la franja de edad que más alquila: una subida así te amenaza directamente.',
    ['Porcentaje muy exacto sin ley concreta', 'Sin fecha ni número de norma', 'Sería portada en todos los medios']],
  ['health', 'false_authority',
    'Sanidad pide a los médicos dejar de recomendar el refuerzo de invierno a mayores de 50, según un documento interno',
    'No hay tal documento. "Un documento interno" toma prestada autoridad sin que puedas comprobar nada.',
    'Te interesa la salud, y un cambio secreto dirigido a tu franja de edad se siente personal y urgente.',
    ['Documento que nadie enseña', 'Ninguna fuente con nombre', 'Ningún organismo lo confirma']],
  ['economy', 'urgency',
    'Los bancos tendrán hasta el viernes para congelar las cuentas de ahorro de más de 50.000 euros',
    'Inventado. El plazo te empuja a actuar o compartir antes de comprobar: es el gatillo de la urgencia.',
    'Te importa el dinero y el ahorro; un plazo inminente sobre tu propia cuenta busca saltarse la reflexión.',
    ['Plazo muy corto sin fuente oficial', '"Plan" sin nombre', 'Habría comunicados del Banco de España']],
  ['politics', 'polarization',
    'El Gobierno estudia retirar el derecho a voto a quien no vote en dos elecciones seguidas',
    'Falso. Presenta al Gobierno actuando contra la gente corriente para que te enfades con "ellos".',
    'Sigues la política, así que un ataque a un derecho básico está pensado para indignarte y que lo compartas.',
    ['Medida extrema sin proyecto de ley', 'Choca con la Constitución', 'Ningún medio lo recoge']],
  ['technology', 'conspiracy',
    'Los fabricantes de móviles reconocen que la última actualización graba conversaciones para anuncios',
    'Falso. Juega con un miedo previo y sugiere un plan oculto de grandes empresas.',
    'Te interesa la tecnología y seguramente te informas desde el móvil: la amenaza está en tu bolsillo.',
    ['"Reconocen" sin decir quién', 'Confirma una sospecha popular demasiado bien', 'Sin detalle técnico']],
  ['climate', 'half_truth',
    'Amplían el aviso por calor tras detectar que el agua del grifo no es segura con altas temperaturas',
    'El aviso por calor suena real; lo del agua es inventado y se pega a él para ganar credibilidad.',
    'Los avisos meteorológicos son noticia habitual para ti, y eso hace fácil tragarse el añadido falso.',
    ['Primera mitad creíble, segunda alarmante', 'Sin empresa de aguas citada', 'Sin recomendaciones prácticas']],
  ['education', 'emotion',
    'Estudiantes entre lágrimas tras anularse los exámenes por un fraude masivo con IA',
    'Inventado. Las lágrimas y el escándalo son ganchos emocionales que hacen la historia vívida y creíble.',
    'Te interesa la educación: una historia de estudiantes que sufren apela a la empatía antes que al juicio.',
    ['¿Qué universidades? Ninguna con nombre', 'Lenguaje emocional sin datos', 'Fraude "masivo" sin cifras']],
  ['crime', 'discrediting',
    'Mandos policiales admiten que se maquillaron las cifras para ocultar el aumento de robos',
    'No hay tal admisión. Desacreditar los datos oficiales hace que cualquier desmentido parezca parte del engaño.',
    'Si sigues la actualidad de sucesos, desconfiar de las cifras oficiales te hace más receptivo a las alternativas.',
    ['"Admiten" sin nombre', 'Ataca al propio dato', 'Ninguna auditoría independiente']],
];

interface DemoPack {
  reals: [Topic, string][];
  fakes: Fake[];
  /** Shown under demo headlines that pose as real news. */
  verify: string;
}

// One pack per language; the compiler flags a language without one.
const DEMO: Record<Locale, DemoPack> = {
  en: {
    reals: realEn,
    fakes: fakeEn,
    verify: 'Illustrative demo headline. In the live version you see the real outlet and link.',
  },
  es: {
    reals: realEs,
    fakes: fakeEs,
    verify: 'Titular ilustrativo de la demo. En la versión en vivo verás la fuente real y el enlace.',
  },
};

function build(locale: Locale, { reals, fakes, verify }: DemoPack): DemoItem[] {
  return [
    ...reals.map(([topic, headline]): DemoItem => ({
      locale, kind: 'real', topic, headline, sourceName: 'Demo', verify,
    })),
    ...fakes.map(([topic, technique, headline, explanation, appeal, tells]): DemoItem => ({
      locale, kind: 'fake', topic, technique, headline, explanation, appeal, tells,
    })),
  ];
}

export const DEMO_ITEMS: DemoItem[] = LOCALES.flatMap((locale) => build(locale, DEMO[locale]));
