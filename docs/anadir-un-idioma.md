# Cómo añadir un idioma

Añadir un idioma son **una ficha en el registro y cinco catálogos de
contenido**. El compilador te dice qué falta: en cuanto añades la ficha,
`npm run typecheck` falla en cada catálogo que todavía no tiene el idioma.
Esta guía recoge esos pasos y lo que no puede comprobar el compilador.

Esta lista se ha comprobado añadiendo dos idiomas de prueba: la web, las
rutas, el selector de idioma y los tests funcionaron sin tocar nada más.

## 1. La ficha: `lib/locales.ts`

Añade una entrada en `REGISTRY` con la clave del idioma (dos o tres letras
minúsculas, es el trozo de la URL: `/pt`, `/fr`):

| Campo | Qué es |
|---|---|
| `label` | Nombre del idioma en sí mismo: `Português` |
| `short` | Etiqueta corta del selector de la cabecera: `PT` |
| `dir` | `'ltr'`, o `'rtl'` para árabe, pastún, hebreo... (ver el apartado de derecha a izquierda) |
| `openGraph` | Para las vistas previas en redes: `pt_PT` |
| `hubSiteLang` | Idioma de la web del hub al que enlazar: `'en'` o `'es'` |
| `variety` | Cómo se le pide a la IA que escriba. Entradas por país y un caso general con `{country}` |
| `topStories` | Cómo se dice "la actualidad del día" dentro del prompt |

`variety` merece cuidado: es lo que evita bulos con la variedad equivocada
(portugués de Brasil o de Portugal, francés de Francia o de Canadá). Se
escribe en inglés, porque es el idioma de las instrucciones al modelo.

## 2. Los cinco catálogos

El compilador los señala por este orden:

1. **Textos de la web** (`lib/i18n/<codigo>.ts` y `lib/i18n/index.ts`).
   Copia `en.ts` y traduce. El tipo `Dict` obliga a tener todos los textos.
   **No cambies ni quites los marcadores** como `{n}`, `{p}` o `{time}`: un test
   falla si falta alguno.
2. **Guía de técnicas** (`lib/i18n/guide.ts`, registro `GUIDES`): las 8
   técnicas, las 4 señales de cada una y la rutina de verificación.
3. **Noticias** (`lib/news/editions.ts`): en `NATIVE`, las ediciones de Google
   News que existen para ese idioma por país; en `FALLBACK`, la edición general
   que se usa si el país no tiene una; en `QUERIES`, las palabras de búsqueda de
   cada tema **en ese idioma**.
4. **Contenido de demostración** (`lib/demo.ts`, registro `DEMO`): al menos 8
   titulares reales y 8 bulos explicados.
5. **Titulares de la portada** (`components/landing/HeroStack.tsx`, registro
   `HERO_SAMPLES`): 3 ejemplos con su técnica y su "por qué".

## 3. Lo que hay que revisar a mano

- **Traducción nativa.** Un primer borrador se puede hacer con IA, pero debe
  revisarlo una persona nativa, como se hizo con el pastún en AIwareness.
- **Página de privacidad.** Es un texto legal: necesita revisión legal en ese
  idioma y no una traducción literal.
- **Cobertura de noticias.** Entra en Google News con ese idioma y varios
  países y comprueba que hay titulares recientes. Si hay muy pocos, el idioma
  no funcionará bien en modo real (es lo que pasó con el valenciano).
- **Una prueba con bulos reales.** Genera una edición y lee los bulos:
  comprueba que están en la variedad correcta y que no suenan traducidos.

## 4. Lo que hacen solos los tests

`npm test` ejecuta para cada idioma del registro:

- que los textos de la web tienen exactamente las mismas claves que el inglés y
  conservan todos los marcadores `{...}`;
- que la guía cubre las 8 técnicas con todos sus campos;
- que hay suficiente contenido de demostración y todos los bulos están
  explicados;
- que hay una búsqueda de noticias para cada tema y una edición de reserva;
- que la ficha está completa (etiqueta, dirección, variedad...).

## 5. Casos especiales

### Más de tres idiomas
Hasta tres, el selector de la cabecera y el del onboarding son botones
compactos. Con cuatro o más pasan solos a ser un menú desplegable
(`COMPACT_MAX` en `components/LanguageSwitch.tsx`).

### Alfabetos distintos del latino
Las tipografías (Newsreader y Work Sans) solo cubren el alfabeto latino, y
las imágenes para compartir (`app/api/og/route.tsx`) cargan sus propias
fuentes desde `lib/og/fonts`. Para cirílico, devanagari, árabe, etc. hay que
añadir una tipografía que los cubra en la web (`app/[locale]/layout.tsx`) y en
las imágenes para compartir.

### Idiomas de derecha a izquierda
El campo `dir: 'rtl'` ya se aplica al `<html>`, pero la hoja de estilos
(`app/globals.css`) usa márgenes y alineaciones físicas (izquierda y
derecha). Hay que revisar el diseño entero y pasar a propiedades lógicas
(`margin-inline-start`...). Es el caso más costoso: AIwareness ya pasó por ello
con el pastún.

## 6. Efecto en el consumo de Gemini

La generación de bulos se reparte por **país e idioma**. Cada idioma nuevo que
se use en un país ya activo suma un grupo más y, por tanto, más peticiones
diarias a Gemini. Con muchos idiomas, vigila el gráfico "Peticiones a Gemini
por día" del panel y ajusta `GEMINI_DAILY_BUDGET`.
