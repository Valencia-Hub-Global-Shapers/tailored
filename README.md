# TAIlored

**La desinformación ya se hace a tu medida. Aprende a ver las costuras.**

TAIlored es un juego gratuito de *prebunking* (inoculación psicológica) del
Global Shapers Valencia Hub. Mezcla titulares reales de los últimos días con
bulos escritos por IA para el perfil de cada jugador (edad, país, intereses,
canales de información) y, tras cada respuesta, explica la técnica de
manipulación, por qué iba dirigida a esa persona y qué pistas la delataban.

Es la evolución de [AIwareness](https://aiwareness.vercel.app): de detectar
imágenes generadas por IA a resistir la desinformación personalizada.

## Qué incluye

- **Landing** con el porqué, cómo funciona, la base científica (referencias
  verificadas con DOI), estadísticas en directo, reglas éticas, origen y FAQ.
- **Tres modos de juego**
  - *La Edición Diaria*: 5 titulares, los mismos para todo tu país e idioma
    ese día. Racha de días seguidos.
  - *Entrenamiento a Medida*: bulos generados para tu perfil, con análisis
    completo.
  - *Muerte Súbita*: titular tras titular hasta el primer fallo, con
    dificultad creciente según el acierto histórico de cada titular.
- **Seguridad en cada respuesta** (a ojo / bastante / segurísimo): puntúa la
  calibración, no solo el acierto.
- **Tu posición en percentiles**: en el mundo, en tu país y en tu
  generación, para la edición de hoy, Muerte Súbita y el acierto a 30 días.
  Más un panel de qué técnicas engañan más, en el mundo y en tu país.
- **Guía de técnicas** (`/es/guide`): las 8 técnicas explicadas, con qué son,
  por qué funcionan, un ejemplo, cómo detectarlas y qué hacer, más la rutina
  de verificación SIFT. Se enlaza desde la landing, el menú, los resultados y
  la página *Tú*, para estudiar antes o después de jugar.
- **Técnica a técnica**: cuántos bulos cazas de cada técnica, para ver cuál te la cuela más.
- **Compartir**: menú nativo del móvil, WhatsApp, X, imagen para stories
  (1080×1920) y vista previa de enlace generada al vuelo. Los bulos nunca se
  comparten, solo la puntuación.
- **Pensado para el móvil**: deslizar para responder, vibración, instalable
  como app (PWA), modo oscuro.
- **Inglés y castellano**.

## Sin cuentas ni inicios de sesión

No hay registro. El navegador genera un identificador aleatorio y lo guarda
en `localStorage` junto con las respuestas del onboarding. Ese identificador
viaja en una cabecera (`x-player-id`), nunca en la URL. Desde la página *Tú*
se puede "empezar de cero": el identificador se sustituye por uno nuevo que nadie
recibe, de modo que las respuestas anteriores se quedan en las estadísticas pero
ya nadie puede enlazarlas con la persona.

## Arquitectura

| Pieza | Tecnología | Coste |
|---|---|---|
| Web y API | Next.js 16 (App Router) en Vercel | Gratis (Hobby) |
| Base de datos | Postgres en [Neon](https://neon.tech) | Gratis |
| Titulares reales | RSS de Google News por país, idioma y tema | Gratis |
| Bulos | [CompactifAI](https://docs.compactif.ai), modelo `quasar-1-2-358b` (cambiable con `AI_MODEL`) | Clave cedida por CompactifAI |

Puntos clave del diseño:

- **La verdad nunca llega al navegador antes de responder.** El servidor
  corrige cada respuesta y exige el orden de la partida, así que no se puede
  hacer trampa desde la consola.
- **Una sola clave de CompactifAI, cedida por ellos.** Los jugadores nunca
  ponen nada. Ver *Consumo de la API* más abajo.
- **Salvaguardas en la generación.** El prompt prohíbe atribuir hechos
  inventados a personas reales, nombrar empresas privadas, implicar a menores o
  dar instrucciones dañinas. El modelo marca si nombra a alguien real y esos
  bulos se descartan.
- **Modo demo.** Sin `AI_API_KEY` el juego funciona con una muestra
  incluida y lo indica en pantalla. Sin `DATABASE_URL` usa una base de datos
  embebida (PGlite) en `.data/`, así que basta `npm run dev` para probarlo.

```
app/
  [locale]/            landing, start (onboarding), play, play/[mode],
                       standing, me, privacy, c (reto)
  api/                 profile, play/start, play/answer, standing, me,
                       stats, geo, og (imágenes), icon, cron/warm
lib/
  ai/                  prompt y cliente de la API de IA (CompactifAI)
  news/                ediciones y RSS de Google News
  db/                  migraciones versionadas y driver (Neon o PGlite)
  content.ts           pool de titulares, caché y edición diaria
  game.ts              partidas, corrección y resúmenes
  standing.ts          percentiles y estadísticas
  locales.ts           registro de idiomas (la única lista de idiomas)
  i18n/                textos en inglés y castellano
components/            tarjeta de noticia, cabecera, percentiles...
```

## Documentación

- [Cómo añadir un idioma](docs/anadir-un-idioma.md): la ficha del registro, los
  cinco catálogos que pide el compilador y lo que hay que revisar a mano.
- [Guía de despliegue](docs/despliegue.md): Vercel, Neon y CompactifAI paso a paso,
  también desde la terminal (`npm run setup:vercel`, `npm run check:deploy`; funcionan también en Windows).
- [Cómo se generan los bulos](docs/como-se-generan-los-bulos.md): qué se le
  envía al modelo, qué devuelve, las 8 técnicas y sus limitaciones.

## Panel del equipo y métricas

En `/es/admin` (o `/en/admin`) hay un panel privado protegido con la
contraseña de `ADMIN_PASSWORD`. Sin esa variable, el panel está desactivado.
Se puede filtrar por periodo (7, 30, 90 días, 1 año o todo) y por país.

- **Alcance:** jugadores, titulares juzgados, partidas, países, acierto,
  bulos cazados, noticias reales creídas y "seguros y equivocados".
- **Uso:** jugadores y titulares por día, jugadores nuevos, partidas por
  jugador, cuántos vuelven otro día y cuántos juegan 7 días o más.
- **Aprendizaje:** acierto en la 1.ª, 2.ª, 3.ª... partida de cada jugador.
  Es la métrica de impacto: si sube, el entrenamiento funciona.
- **Quién cae en qué:** mapa de calor de técnica por franja de edad, y tablas
  por país, edad y modo de juego.
- **Coste:** peticiones a la IA por día frente al presupuesto y bulos
  generados.
- **Exportación CSV** para informes: resumen por país y edad, y todas las
  respuestas con el jugador sustituido por un código irreversible.

## Consumo de la API

Todo está pensado para gastar el mínimo de peticiones a la IA:

- **Solo se genera lo que alguien juega.** No hay nada pregenerado para
  países o temas sin jugadores. Cada lote lo dispara un jugador real y se
  comparte con todo su país e idioma durante el día (y se reutiliza 3 días).
- **Edición Diaria:** 1 petición por país e idioma y día. La tarea nocturna
  (`/api/cron/warm`) solo la prepara para países con jugadores en la última
  semana; un país nuevo se genera con su primer jugador.
- **Entrenamiento:** como mucho 1 petición por partida, que cubre a la vez
  todos los temas que falten. El siguiente jugador del mismo país con esos
  intereses no gasta nada.
- **Muerte Súbita:** lotes de unos 10 bulos. Cuando quedan menos de 5 sin
  ver, el siguiente lote se genera en segundo plano, sin esperas.
- **Modelos:** un solo modelo, `quasar-1-2-358b` por defecto, para todo.
  Para cambiarlo basta con la variable `AI_MODEL`, sin tocar código.
  `AI_FALLBACK_MODELS` (opcional, separados por comas) indica modelos de
  respaldo que se prueban en orden si el principal falla, por ejemplo si
  CompactifAI deja de servirlo. Si un modelo está saturado (error 5xx), se
  reintenta una vez a los 2 segundos. Si no admite JSON schema (error 400), se
  repite en modo JSON simple. Tras un error, el modelo se deja en pausa: 1
  minuto si está saturado, lo que indique `Retry-After` si hay límite de
  peticiones (429), 10 minutos si no responde a tiempo y 1 hora si la clave no
  vale o el modelo ya no existe (401, 403, 404).
- **Topes:** máximo 16 bulos por país, idioma y tema al día, y un presupuesto
  propio (`AI_DAILY_BUDGET`, 450 por defecto) para acotar el gasto. Si no queda presupuesto, se reutilizan bulos de los últimos 4
  meses (`FAKE_MAX_AGE_DAYS`), primero los más recientes. Si ese país e
  idioma todavía no tiene ninguno, se toman prestados bulos de otros países en
  el mismo idioma (una Edición Diaria así no se guarda, para que el siguiente
  jugador reciba una hecha para su país). Solo si tampoco hay de esos, la
  partida se juega solo con titulares reales.
- **Reintentos:** si la IA falla para un país, el país se apunta en una lista
  (una entrada por país, idioma y tipo de partida, con los temas que faltan) y
  se reintenta con pausas crecientes (1, 2, 4, 8, 16 y luego cada 30 minutos)
  durante un día como máximo. Mientras espera, los jugadores de ese país no
  llaman a la IA: reciben enseguida bulos anteriores o prestados y sus temas
  se suman al próximo reintento. Los reintentos se lanzan después de cada
  respuesta de cualquier jugador, cada 10 minutos desde GitHub Actions
  (`.github/workflows/retry.yml`, necesita `SITE_URL` y `CRON_SECRET` en el
  repositorio) y en el cron diario. Se detienen al gastar el 80% del
  presupuesto diario, para dejar el resto a los jugadores. El panel muestra
  los países pendientes y "recovered on retry" cuando lo consigue.
- **Titulares reales:** RSS gratuito, cada fuente se consulta como mucho una
  vez cada 3 horas.

Prueba con servicios simulados: 3 jugadores de España y 1 de México jugando la
edición diaria y el entrenamiento costaron 3 peticiones en total; 40
respuestas seguidas de Muerte Súbita, 2 peticiones más.

**Precios y límites:** consulta las páginas *Pricing* y *Rate limits* de
https://docs.compactif.ai y ajusta `AI_DAILY_BUDGET` a lo acordado con
CompactifAI.

**Capacidad estimada:** el gasto depende del número de países e idiomas
activos y de los temas que se juegan, no del número de jugadores. Un país
con mucha actividad consume unas 10 a 15 peticiones al día (1 de la Edición
Diaria, varias de Entrenamiento y recargas de Muerte Súbita); uno con poca
actividad, de 1 a 3. Con unas 450 peticiones al día caben del orden de 30 a
40 países muy activos, o bastantes más con actividad moderada, juegue la
cantidad de gente que juegue en cada uno.

## Privacidad y protección frente a abusos

- **Edad mínima de 14 años**, como exige la normativa española para que un
  menor consienta el tratamiento de sus datos. La franja más joven es 14 a 17.
- **Política de privacidad** en `/es/privacy`: responsable, datos tratados,
  finalidades, base legal, proveedores, conservación y derechos. Es un
  borrador razonable, pero **debe revisarlo alguien con formación legal antes
  del lanzamiento**. Define `NEXT_PUBLIC_CONTACT_EMAIL` para el contacto.
- **Límites de uso** guardados en la base de datos (por jugador y por IP) para
  creación de perfiles, partidas, respuestas, lecturas y acceso al panel. Las
  IP nunca se guardan: solo un código irreversible (`RATE_LIMIT_SALT`) que la
  tarea diaria borra en menos de 48 horas.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # opcional: añade AI_API_KEY
npm run dev
```

Abre http://localhost:3000.

### Comprobaciones y tests

| Comando | Qué hace |
|---|---|
| `npm run typecheck` | Comprobación de tipos |
| `npm run lint` | Lint |
| `npm test` | Tests unitarios y de integración (Vitest, base de datos en memoria, API de IA y Google News simulados) |
| `npm run build && npm run test:e2e` | Prueba de extremo a extremo con navegador (Playwright): portada, onboarding, partida completa en móvil, panel y privacidad |

Los tests de integración comprueban, entre otras cosas, que la verdad nunca
llega antes de responder, que no se puede contestar fuera de orden ni la
partida de otro, cuántas peticiones a la IA cuesta jugar, que se descartan los
bulos que nombran a personas reales, el salto al modelo de respaldo cuando
el principal falla y los límites de uso. GitHub Actions (`.github/workflows/ci.yml`) lo
ejecuta todo en cada cambio.

## Despliegue

La guía completa, paso a paso, está en
[docs/despliegue.md](docs/despliegue.md): clave de CompactifAI,
proyecto en Vercel, base de datos en Neon (región Frankfurt), variables de
entorno, comprobaciones, configuración recomendada y problemas frecuentes.

## Hoja de ruta con financiación

Hoy todo es gratuito. Si llega financiación (por ejemplo, un premio a la
innovación), la plataforma crecería así:

| Área | Ahora (coste cero) | Con financiación |
|---|---|---|
| Texto | Lotes compartidos por país y tema, con tope diario | Generación en tiempo real para todos, varios modelos, revisión humana de muestras |
| Imágenes | AIwareness como proyecto hermano | Imágenes generadas a medida para cada bulo (tarjetas de redes, capturas falsas) |
| Nuevos formatos | Titulares | Audios falsos (estafas de voz por WhatsApp), vídeos cortos, simulación de chats y feeds |
| Pedagogía | Explicación por técnica tras cada respuesta | Dificultad adaptativa por jugador, modo "crea tú el bulo", kits para colegios y talleres |
| Idiomas | Inglés y castellano | Más idiomas con revisión nativa, empezando por los de la red de hubs |
| Impacto | Datos agregados anónimos | Estudio con universidad (grupo control, seguimiento a 3 meses) e informe anual global |

---

Un proyecto del **Global Shapers Valencia Hub**. La Global Shapers Community
es una iniciativa del Foro Económico Mundial.
