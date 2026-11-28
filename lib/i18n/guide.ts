import type { Locale, Technique } from '@/lib/domain';

export interface TechniqueGuide {
  what: string;
  why: string;
  example: { kicker: string; headline: string };
  signs: string[];
  action: string;
}

export interface Guide {
  meta: string;
  eyebrow: string;
  title: string;
  lead: string;
  jump: string;
  labels: { what: string; why: string; example: string; signs: string; action: string };
  exampleNote: string;
  techniques: Record<Technique, TechniqueGuide>;
  routine: {
    eyebrow: string;
    title: string;
    lead: string;
    steps: { title: string; text: string }[];
    source: string;
    sourceUrl: string;
  };
  ai: { eyebrow: string; title: string; text: string[] };
  cta: { title: string; text: string; button: string };
  link: string;
}

const en: Guide = {
  meta: 'A guide to the eight disinformation techniques and how to spot them.',
  eyebrow: 'Technique guide',
  title: 'Eight tricks. Learn them once, spot them everywhere.',
  lead: 'Almost every piece of disinformation leans on a handful of manipulation techniques. Knowing them in advance is a form of inoculation in itself: once you have seen the trick explained, it works far less well on you. Read the guide, then put it to the test.',
  jump: 'Jump to a technique',
  labels: {
    what: 'What it is',
    why: 'Why it works',
    example: 'Example',
    signs: 'How to spot it',
    action: 'What to do',
  },
  exampleNote: 'Invented for this guide',
  techniques: {
    emotion: {
      what: 'The headline is built to trigger fear, outrage, disgust or pity. The feeling arrives before the facts, and strong feelings make us share faster and check less.',
      why: 'Under strong emotion we think less carefully. False stories that provoke surprise and disgust also travel further online than true ones.',
      example: { kicker: 'Education', headline: 'Students left in tears as universities cancel exams after mass AI cheating scandal' },
      signs: [
        'Charged words: outrage, terror, tears, scandal, shocking.',
        'You feel something strongly before you know what actually happened.',
        'Few checkable details: who, where, when, how many.',
        'An invitation to share "so everyone knows".',
      ],
      action: 'Notice the feeling and pause. Then ask: what exactly happened, and who says so?',
    },
    polarization: {
      what: 'It splits the world into "us" and "them" and presents a whole group as the enemy: migrants, young people, pensioners, the government, "the elites".',
      why: 'We accept more easily whatever favours our own group and harms the other, and anger at a group is very shareable.',
      example: { kicker: 'Politics', headline: 'Government plans to strip voting rights from citizens who miss two elections in a row' },
      signs: [
        'A whole group is blamed for a problem.',
        'Phrases like "they want", "they are coming for", "people like us".',
        'No nuance and no other side of the story.',
        'It targets people rather than ideas or facts.',
      ],
      action: 'Ask how someone on the other side would tell the same story, and look for it in outlets with different leanings.',
    },
    conspiracy: {
      what: 'It suggests that powerful people are secretly behind something and "do not want you to know".',
      why: 'It offers a simple explanation for complex events and makes the reader feel they know a hidden truth.',
      example: { kicker: 'Technology', headline: 'Phone makers confirm new update lets microphones record conversations for ad targeting' },
      signs: [
        '"What they are not telling you", "finally admitted", "cover-up".',
        'Lack of evidence is presented as proof that something is being hidden.',
        'Anonymous insiders instead of named, checkable sources.',
        'It confirms something you always suspected a little too neatly.',
      ],
      action: 'Ask what evidence would change your mind. If missing evidence counts as proof, be wary.',
    },
    false_authority: {
      what: 'It borrows credibility from "a study", "experts", "doctors" or "sources in the ministry" without giving you any way to check.',
      why: 'Trusting authority is a useful shortcut, so a vague reference to one lowers our guard.',
      example: { kicker: 'Health', headline: 'Doctors quietly advised to stop recommending winter booster for over-50s, leaked memo shows' },
      signs: [
        'A study, expert or report with no name, institution or date.',
        '"Leaked" or "internal" documents nobody shows you.',
        'Official-sounding titles that cannot be traced.',
        'No link to the original source.',
      ],
      action: 'Look for the original: who said it, which institution, where it was published. If you cannot find it, treat it as unconfirmed.',
    },
    fabricated_data: {
      what: 'An exact figure, such as 23%, 50,000 or "4 in 10", that sounds official but is made up. Generative AI makes this trick very cheap.',
      why: 'Precise numbers feel rigorous, and we almost never check them.',
      example: { kicker: 'Housing', headline: 'Landlords to gain right to raise rent by 23% mid-contract under new housing rules' },
      signs: [
        'A very precise number with no source.',
        'A dramatic figure with no time frame or comparison.',
        'You cannot find the same number anywhere else.',
        'No law, report or dataset is named.',
      ],
      action: 'Look for the number in official statistics or other outlets, and ask: 23% of what, since when, according to whom?',
    },
    discrediting: {
      what: 'It attacks journalists, scientists, fact-checkers or official data to avoid talking about the facts.',
      why: 'If you stop trusting the messenger, every later correction looks like part of the lie.',
      example: { kicker: 'Crime', headline: 'Police chiefs admit crime figures were rewritten to hide rise in street robberies' },
      signs: [
        '"The media are lying", "bought scientists", "rigged figures".',
        'The debate shifts from evidence to people.',
        'Fact-checks are dismissed in advance.',
        'No independent audit or source backs the accusation.',
      ],
      action: 'Separate the claim from who makes it, and check the data against more than one independent source.',
    },
    urgency: {
      what: 'Deadlines and calls to act right now: "until Friday", "share before it is deleted", "act today".',
      why: 'Time pressure stops us thinking. It is the same trick used in phone and message scams.',
      example: { kicker: 'Money', headline: 'Banks given until Friday to freeze savings accounts above 50,000 under emergency plan' },
      signs: [
        'An imminent deadline.',
        'Words like urgent, breaking, last chance.',
        'It asks you to act: move money, forward the message, click.',
        'Serious consequences if you do not act now.',
      ],
      action: 'Truly urgent measures appear on official channels and in every outlet. Wait ten minutes and check before acting or sharing.',
    },
    half_truth: {
      what: 'It starts from a real, recent fact and stitches on a false detail or a false consequence.',
      why: 'The true part lends its credibility to the false part. It is the hardest technique to spot.',
      example: { kicker: 'Climate', headline: 'Heat warning extended after scientists find local water supply unsafe in high temperatures' },
      signs: [
        'You recognise the first half; the second half is surprising.',
        'The alarming part has no source of its own.',
        'A real event is used out of context or with the wrong date.',
        'No practical advice, which a genuine alert would include.',
      ],
      action: 'Check each part separately. A true detail does not make the whole story true.',
    },
  },
  routine: {
    eyebrow: 'A habit for every headline',
    title: 'Four moves before you believe or share.',
    lead: 'Professional fact-checkers do not read more carefully; they leave the page and check elsewhere. This routine, known as SIFT, takes less than a minute.',
    steps: [
      { title: 'Stop', text: 'If a headline makes you feel something strongly, that is the moment to pause, not to share.' },
      { title: 'Investigate the source', text: 'Who published it? Search the outlet or account name and see what others say about it.' },
      { title: 'Find better coverage', text: 'Search the claim itself. If it were true and important, several independent outlets would carry it.' },
      { title: 'Trace to the original', text: 'Follow quotes, figures and studies back to where they first appeared, and check the date.' },
    ],
    source: 'SIFT method by Mike Caulfield',
    sourceUrl: 'https://hapgood.us/2019/06/19/sift-the-four-moves/',
  },
  ai: {
    eyebrow: 'And what about AI?',
    title: 'Do not hunt for traces of AI. Check the claim.',
    text: [
      'It is tempting to look for signs that a text or image was made by AI. Those signs disappear with every new model, and real content gets wrongly flagged too.',
      'What does not go out of date is checking what a headline claims, who is behind it and whether anyone else confirms it. The techniques in this guide are the same whether a person or a machine wrote the lie.',
    ],
  },
  cta: {
    title: 'Ready to test yourself?',
    text: 'Tailored Training mixes real headlines with fakes written for your profile and shows you which technique each one used.',
    button: 'Start training',
  },
  link: 'Read the technique guide',
};

const es: Guide = {
  meta: 'Guía de las ocho técnicas de desinformación y cómo detectarlas.',
  eyebrow: 'Guía de técnicas',
  title: 'Ocho trucos. Apréndelos una vez y los verás en todas partes.',
  lead: 'Casi toda la desinformación se apoya en un puñado de técnicas de manipulación. Conocerlas de antemano ya es una forma de inoculación: cuando te han explicado el truco, funciona mucho peor contigo. Lee la guía y luego ponte a prueba.',
  jump: 'Ir a una técnica',
  labels: {
    what: 'Qué es',
    why: 'Por qué funciona',
    example: 'Ejemplo',
    signs: 'Cómo detectarla',
    action: 'Qué hacer',
  },
  exampleNote: 'Inventado para esta guía',
  techniques: {
    emotion: {
      what: 'El titular está construido para provocar miedo, indignación, asco o pena. La emoción llega antes que los hechos, y las emociones fuertes nos hacen compartir más rápido y comprobar menos.',
      why: 'Con una emoción intensa pensamos con menos cuidado. Además, los bulos que provocan sorpresa y asco se difunden más en redes que las noticias verdaderas.',
      example: { kicker: 'Educación', headline: 'Estudiantes entre lágrimas tras anularse los exámenes por un fraude masivo con IA' },
      signs: [
        'Palabras cargadas: indignante, terror, lágrimas, escándalo, impactante.',
        'Sientes algo con fuerza antes de saber qué ha pasado exactamente.',
        'Pocos datos comprobables: quién, dónde, cuándo, cuántos.',
        'Te invita a compartir "para que todo el mundo lo sepa".',
      ],
      action: 'Fíjate en lo que sientes y para. Después pregúntate: ¿qué ha pasado exactamente y quién lo dice?',
    },
    polarization: {
      what: 'Divide el mundo en "nosotros" y "ellos" y presenta a un grupo entero como el enemigo: inmigrantes, jóvenes, pensionistas, el Gobierno, "las élites".',
      why: 'Aceptamos con más facilidad lo que favorece a nuestro grupo y perjudica al otro, y la rabia contra un grupo se comparte muchísimo.',
      example: { kicker: 'Política', headline: 'El Gobierno estudia retirar el derecho a voto a quien no vote en dos elecciones seguidas' },
      signs: [
        'Culpa a un grupo entero de un problema.',
        'Frases como "quieren", "vienen a por", "la gente como nosotros".',
        'Sin matices y sin la otra versión de la historia.',
        'Apunta a personas, no a ideas ni a hechos.',
      ],
      action: 'Pregúntate cómo contaría la misma historia alguien del otro lado y búscala en medios de líneas distintas.',
    },
    conspiracy: {
      what: 'Insinúa que los poderosos están detrás de algo en secreto y "no quieren que lo sepas".',
      why: 'Ofrece una explicación sencilla para hechos complejos y hace sentir al lector que conoce una verdad oculta.',
      example: { kicker: 'Tecnología', headline: 'Los fabricantes de móviles reconocen que la última actualización graba conversaciones para anuncios' },
      signs: [
        '"Lo que no te cuentan", "por fin lo reconocen", "lo ocultan".',
        'La falta de pruebas se presenta como prueba de que se está ocultando algo.',
        'Fuentes anónimas "de dentro" en lugar de fuentes con nombre y comprobables.',
        'Confirma demasiado bien algo que siempre habías sospechado.',
      ],
      action: 'Pregúntate qué prueba te haría cambiar de opinión. Si la ausencia de pruebas cuenta como prueba, desconfía.',
    },
    false_authority: {
      what: 'Toma prestada credibilidad de "un estudio", "expertos", "médicos" o "fuentes del ministerio" sin darte forma de comprobarlo.',
      why: 'Fiarnos de la autoridad es un atajo útil, así que una referencia vaga a ella nos baja la guardia.',
      example: { kicker: 'Salud', headline: 'Sanidad pide a los médicos dejar de recomendar el refuerzo de invierno a mayores de 50, según un documento interno' },
      signs: [
        'Un estudio, experto o informe sin nombre, institución ni fecha.',
        'Documentos "filtrados" o "internos" que nadie enseña.',
        'Cargos que suenan oficiales pero que no se pueden rastrear.',
        'Ningún enlace a la fuente original.',
      ],
      action: 'Busca el original: quién lo dijo, qué institución, dónde se publicó. Si no lo encuentras, trátalo como no confirmado.',
    },
    fabricated_data: {
      what: 'Una cifra exacta, como un 23%, 50.000 euros o "4 de cada 10", que suena oficial pero es inventada. La IA generativa abarata muchísimo este truco.',
      why: 'Los números precisos parecen rigurosos y casi nunca los comprobamos.',
      example: { kicker: 'Vivienda', headline: 'Los caseros podrán subir un 23% el alquiler a mitad de contrato con la nueva ley de vivienda' },
      signs: [
        'Un número muy exacto sin fuente.',
        'Una cifra dramática sin periodo ni comparación.',
        'No encuentras ese mismo número en ningún otro sitio.',
        'No se cita ninguna ley, informe ni base de datos concreta.',
      ],
      action: 'Busca la cifra en estadísticas oficiales u otros medios y pregúntate: ¿un 23% de qué, desde cuándo y según quién?',
    },
    discrediting: {
      what: 'Ataca a periodistas, científicos, verificadores o datos oficiales para no tener que hablar de los hechos.',
      why: 'Si dejas de fiarte del mensajero, cualquier desmentido posterior parece parte del engaño.',
      example: { kicker: 'Sucesos', headline: 'Mandos policiales admiten que se maquillaron las cifras para ocultar el aumento de robos' },
      signs: [
        '"Los medios mienten", "científicos comprados", "cifras amañadas".',
        'El debate pasa de las pruebas a las personas.',
        'Descarta de antemano cualquier verificación.',
        'Ninguna auditoría ni fuente independiente respalda la acusación.',
      ],
      action: 'Separa la afirmación de quién la hace y contrasta los datos con más de una fuente independiente.',
    },
    urgency: {
      what: 'Plazos y llamadas a actuar ya: "hasta el viernes", "compártelo antes de que lo borren", "hazlo hoy".',
      why: 'La presión del tiempo nos impide pensar. Es el mismo truco de las estafas por teléfono y por mensaje.',
      example: { kicker: 'Dinero', headline: 'Los bancos tendrán hasta el viernes para congelar las cuentas de ahorro de más de 50.000 euros' },
      signs: [
        'Un plazo inminente.',
        'Palabras como urgente, última hora, última oportunidad.',
        'Te pide actuar: mover dinero, reenviar el mensaje, hacer clic.',
        'Consecuencias graves si no actúas ya.',
      ],
      action: 'Las medidas urgentes de verdad aparecen en canales oficiales y en todos los medios. Espera diez minutos y comprueba antes de actuar o compartir.',
    },
    half_truth: {
      what: 'Parte de un hecho real y reciente y le cose un detalle falso o una consecuencia falsa.',
      why: 'La parte verdadera presta su credibilidad a la falsa. Es la técnica más difícil de detectar.',
      example: { kicker: 'Clima', headline: 'Amplían el aviso por calor tras detectar que el agua del grifo no es segura con altas temperaturas' },
      signs: [
        'La primera mitad te suena; la segunda te sorprende.',
        'La parte alarmante no tiene fuente propia.',
        'Un hecho real usado fuera de contexto o con la fecha equivocada.',
        'Sin recomendaciones prácticas, que una alerta real sí incluiría.',
      ],
      action: 'Comprueba cada parte por separado. Que un detalle sea cierto no hace cierta toda la historia.',
    },
  },
  routine: {
    eyebrow: 'Un hábito para cada titular',
    title: 'Cuatro pasos antes de creer o compartir.',
    lead: 'Los verificadores profesionales no leen con más atención: salen de la página y comprueban en otros sitios. Esta rutina, conocida como SIFT, lleva menos de un minuto.',
    steps: [
      { title: 'Para', text: 'Si un titular te hace sentir algo con fuerza, ese es el momento de parar, no de compartir.' },
      { title: 'Investiga la fuente', text: '¿Quién lo publica? Busca el nombre del medio o de la cuenta y mira qué dicen otros de ella.' },
      { title: 'Busca otra cobertura', text: 'Busca la afirmación en sí. Si fuera cierta e importante, la publicarían varios medios independientes.' },
      { title: 'Rastrea el original', text: 'Sigue las citas, cifras y estudios hasta donde aparecieron por primera vez y comprueba la fecha.' },
    ],
    source: 'Método SIFT de Mike Caulfield',
    sourceUrl: 'https://hapgood.us/2019/06/19/sift-the-four-moves/',
  },
  ai: {
    eyebrow: '¿Y la IA?',
    title: 'No busques huellas de IA. Comprueba lo que se afirma.',
    text: [
      'Es tentador buscar señales de que un texto o una imagen los ha hecho una IA. Esas señales desaparecen con cada modelo nuevo, y además se acaba sospechando de contenido real.',
      'Lo que no caduca es comprobar qué afirma un titular, quién está detrás y si alguien más lo confirma. Las técnicas de esta guía son las mismas tanto si la mentira la escribe una persona como si la escribe una máquina.',
    ],
  },
  cta: {
    title: '¿Te pones a prueba?',
    text: 'El Entrenamiento a Medida mezcla titulares reales con bulos escritos para tu perfil y te enseña qué técnica usa cada uno.',
    button: 'Empezar a entrenar',
  },
  link: 'Leer la guía de técnicas',
};

const GUIDES: Record<Locale, Guide> = { en, es };

export function getGuide(locale: Locale): Guide {
  return GUIDES[locale];
}
