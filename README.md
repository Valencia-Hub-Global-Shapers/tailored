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
se puede borrar todo (servidor y navegador).

## Arquitectura

| Pieza | Tecnología | Coste |
|---|---|---|
| Web y API | Next.js 16 (App Router) en Vercel | Gratis (Hobby) |
| Base de datos | Postgres en [Neon](https://neon.tech) | Gratis |
| Titulares reales | RSS de Google News por país, idioma y tema | Gratis |
| Bulos | Gemini (`gemini-flash-latest` por defecto) | Plan gratuito |

Puntos clave del diseño:

- **La verdad nunca llega al navegador antes de responder.** El servidor
  corrige cada respuesta y exige el orden de la partida, así que no se puede
  hacer trampa desde la consola.
- **Caché por segmento.** Los bulos se generan por país + idioma + tema +
  franja de edad y se reutilizan 72 h. El coste de la API apenas crece con el
  número de jugadores. Un bloqueo en base de datos evita generar dos veces lo
  mismo cuando llegan muchos jugadores a la vez.
- **Clave propia (BYOK).** Quien pegue su clave de Gemini en *Tú* recibe bulos
  nuevos generados solo para su perfil completo. La clave se guarda en su
  navegador y solo viaja con sus peticiones; el servidor no la almacena.
- **Salvaguardas en la generación.** El prompt prohíbe atribuir hechos
  inventados a personas reales, nombrar empresas privadas, implicar a menores o
  dar instrucciones dañinas. El modelo marca si nombra a alguien real y esos
  bulos se descartan.
- **Modo demo.** Sin `GEMINI_API_KEY` el juego funciona con una muestra
  incluida y lo indica en pantalla. Sin `DATABASE_URL` usa una base de datos
  embebida (PGlite) en `.data/`, así que basta `npm run dev` para probarlo.

```
app/
  [locale]/            landing, start (onboarding), play, play/[mode],
                       standing, me, privacy, c (reto)
  api/                 profile, play/start, play/answer, standing, me,
                       stats, geo, og (imágenes), icon, cron/warm
lib/
  ai/                  prompt y cliente de Gemini
  news/                ediciones y RSS de Google News
  db/                  esquema SQL y driver (Neon o PGlite)
  content.ts           pool de titulares, caché y edición diaria
  game.ts              partidas, corrección y resúmenes
  standing.ts          percentiles y estadísticas
  i18n/                textos en inglés y castellano
components/            tarjeta de noticia, cabecera, percentiles...
```

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # opcional: añade GEMINI_API_KEY
npm run dev
```

Abre http://localhost:3000. Comprobaciones: `npm run typecheck`,
`npm run lint` y `npm run build`.

## Despliegue

1. **Neon**: crea un proyecto gratuito y copia la cadena de conexión. El
   esquema se aplica solo en la primera conexión (o pega
   `lib/db/schema.sql` en el editor SQL).
2. **Gemini**: crea una clave gratuita en https://aistudio.google.com/apikey.
3. **Vercel**: importa este repositorio y define las variables:
   - `DATABASE_URL`
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_SITE_URL` (la URL pública, para enlaces e imágenes)
   - `CRON_SECRET` (opcional, protege `/api/cron/warm`)
4. `vercel.json` programa cada día a las 00:07 UTC la preparación de la
   Edición Diaria de cada país activo, para que nadie espere a la generación.

## Hoja de ruta con financiación

Hoy todo es gratuito. Si llega financiación (por ejemplo, un premio a la
innovación), la plataforma crecería así:

| Área | Ahora (coste cero) | Con financiación |
|---|---|---|
| Texto | Pools por segmento cada 72 h; BYOK para generación personal | Generación en tiempo real para todos, varios modelos, revisión humana de muestras |
| Imágenes | AIwareness como proyecto hermano | Imágenes generadas a medida para cada bulo (tarjetas de redes, capturas falsas) |
| Nuevos formatos | Titulares | Audios falsos (estafas de voz por WhatsApp), vídeos cortos, simulación de chats y feeds |
| Pedagogía | Explicación por técnica tras cada respuesta | Dificultad adaptativa por jugador, modo "crea tú el bulo", kits para colegios y talleres |
| Idiomas | Inglés y castellano | Más idiomas con revisión nativa, empezando por los de la red de hubs |
| Impacto | Datos agregados anónimos | Estudio con universidad (grupo control, seguimiento a 3 meses) e informe anual global |

---

Un proyecto del **Global Shapers Valencia Hub**. La Global Shapers Community
es una iniciativa del Foro Económico Mundial.
