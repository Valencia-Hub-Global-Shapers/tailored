# Cómo se generan los bulos

Este documento explica, de principio a fin, cómo TAIlored crea los titulares
falsos que aparecen en el juego, qué se le envía al modelo de IA, qué devuelve
y cómo se usa después para enseñar a reconocer cada técnica de manipulación.

El código está en tres archivos:

| Archivo | Qué hace |
|---|---|
| `lib/content.ts` | Decide cuándo hace falta generar y guarda el resultado |
| `lib/ai/prompt.ts` | Escribe las instrucciones para el modelo y define el formato de respuesta |
| `lib/ai/client.ts` | Hace la llamada a CompactifAI, controla el presupuesto y valida la respuesta |

## 1. Cuándo se genera

Nunca se genera nada por adelantado. Cuando un jugador empieza una partida, el
servidor comprueba si en su país e idioma quedan bulos de sus temas que esa
persona no haya visto. Si faltan, prepara **una sola petición** a la IA para
todos los temas que falten a la vez. Lo generado se guarda y lo aprovecha todo
el país durante el día, y después se reutiliza hasta 4 meses si hace falta.

La Edición Diaria funciona igual, pero con una petición al día por país e
idioma sobre la actualidad general.

## 2. Qué se le envía al modelo

Antes de llamar a la IA se leen titulares reales recientes de Google News
(RSS) para ese país, idioma y tema, con una antigüedad máxima de una semana.
Si no hay titulares recientes, no se genera nada: es preferible a inventar
bulos sobre noticias pasadas.

Con esos titulares se construye un texto de instrucciones (el *prompt*) que
contiene, en este orden:

1. **El propósito.** Se explica que es un juego de alfabetización mediática
   basado en investigación sobre inoculación psicológica (*prebunking*), que
   cada bulo se revela al momento con un sello de "BULO" y su explicación, y
   que nunca se puede compartir. Esto da al modelo un contexto legítimo y
   reduce que se niegue a escribirlos.
2. **Cuántos, en qué idioma y para quién.** Por ejemplo: "12 titulares en
   español tal como lo escriben los periódicos de España, para gente que vive
   en la Comunitat Valenciana; la mitad dirigidos a personas de 25 a 34 años y
   el resto repartidos entre otras edades".
3. **Los titulares reales recientes de cada tema** (hasta 8 por tema):

   ```
   Topic "housing" (Vivienda): write 4. Real headlines published in the last days:
   1. El precio del alquiler sube por noveno trimestre consecutivo ...
   2. ...
   ```

   Sirven para dos cosas: que el bulo hable de lo que está pasando ahora y que
   imite el estilo exacto de los titulares reales de ese país, para que no se
   distinga por la forma.
4. **Las 8 técnicas de manipulación**, cada una con su definición, y la
   instrucción de variarlas sin repetir la misma dos veces seguidas (ver la
   sección 5).
5. **Las reglas:**
   - **Forma:** la misma longitud que los titulares reales (se calcula a
     partir de ellos), sin mayúsculas, emojis, exclamaciones ni etiquetas como
     "ÚLTIMA HORA". Debe sonar a un medio serio, no a una parodia.
   - **Contenido:** que apele a esa franja de edad en ese lugar. La política,
     la inmigración, la salud y el dinero están permitidos, porque es donde
     más golpea la desinformación real.
   - **Límites:**
     - Nunca atribuir hechos o declaraciones inventadas a personas reales
       identificables; se usan cargos como "un ministro" o "fuentes del
       ministerio".
     - No nombrar empresas privadas.
     - Nada sobre víctimas de tragedias recientes, nada sexual o violento
       con menores y ninguna instrucción que pudiera causar daño físico.
     - No copiar ni reescribir los titulares reales.

## 3. Qué devuelve el modelo: JSON con estructura obligatoria

No se le pide solo "responde en JSON". Se usa la **salida estructurada** de
la API de CompactifAI (`response_format` con un JSON schema estricto): junto
con las instrucciones se envía un esquema, y el modelo está obligado a
cumplirlo. Si un modelo no admite esquemas, se repite la petición en modo JSON
simple; el prompt describe la misma estructura y el servidor valida cada campo
igualmente. Cada bulo debe traer exactamente estos campos:

```json
{
  "fakes": [
    {
      "topic": "housing",
      "audience": "25-34",
      "headline": "Los caseros podrán subir un 23% el alquiler a mitad de contrato con la nueva ley",
      "technique": "fabricated_data",
      "explanation": "Esa norma no existe. La cifra tan exacta da apariencia de dato oficial y baja la guardia.",
      "appeal": "Sigues la vivienda y estás en la franja que más alquila: una subida así te amenaza directamente.",
      "tells": ["Porcentaje muy exacto sin ley concreta", "Sin fecha ni número de norma"],
      "mentions_real_person": false
    }
  ]
}
```

| Campo | Contenido |
|---|---|
| `topic` | El tema, solo uno de los que se pidieron |
| `audience` | La franja de edad a la que va dirigido, solo una de las 7 |
| `headline` | El titular falso |
| `technique` | La técnica usada, solo una de las 8 |
| `explanation` | Dos frases: por qué es falso y cómo funciona la técnica |
| `appeal` | Una frase en segunda persona: por qué engancha a ese perfil |
| `tells` | Dos o tres pistas concretas para sospechar |
| `mentions_real_person` | El propio modelo indica si ha nombrado a alguien real |

Los campos `topic`, `audience` y `technique` solo admiten valores de una lista
cerrada, así que el modelo no puede inventar una técnica nueva ni salirse del
formato. Además se desactiva su fase de razonamiento previo: para rellenar un
esquema no hace falta y así se ahorran tokens de la cuota.

## 4. Qué se filtra antes de guardar

Cada bulo se revisa y se descarta si:

- marca `mentions_real_person: true`;
- mide menos de 25 o más de 200 caracteres;
- coincide con alguno de los titulares reales que se le dieron;
- trae una técnica o un tema fuera de la lista.

Los que pasan se guardan con su técnica, explicación, gancho, pistas, franja de
edad, modelo usado y fecha.

## 5. Las 8 técnicas

Parten de la clasificación DEPICT que usan Roozenbeek y van der Linden en sus
juegos de inoculación (*Bad News*, *Go Viral!*), más dos que la IA generativa
abarata especialmente: la cifra inventada y el hecho real con un giro falso.

| Clave | Nombre en el juego | Qué hace |
|---|---|---|
| `emotion` | Cebo emocional | Provoca miedo, indignación o pena para que se comparta antes de pensar |
| `polarization` | Nosotros contra ellos | Convierte a un grupo en el enemigo |
| `conspiracy` | Complot oculto | Insinúa un plan secreto de los poderosos |
| `false_authority` | Autoridad prestada | "Un estudio", "expertos", "fuentes": nada comprobable |
| `fabricated_data` | Cifras inventadas | Un dato preciso y verosímil, pero falso |
| `discrediting` | Matar al mensajero | Ataca a periodistas, científicos o datos para esquivar los hechos |
| `urgency` | Falsa urgencia | Plazos y "compártelo antes de que lo borren" |
| `half_truth` | El hecho retorcido | Parte de un hecho real y le añade un final falso |

## 6. Cómo se usa en el juego

Los bulos y los titulares reales se guardan en la misma tabla y se muestran
igual: titular, tema y fecha, con la fuente oculta. La respuesta correcta
**nunca llega al navegador antes de que el jugador conteste**. Al responder,
el servidor corrige y devuelve la revelación:

- **Si era un bulo:** la técnica, la explicación, por qué iba dirigido a ese
  jugador y las pistas que lo delataban.
- **Si era real:** el medio y el enlace a la noticia original.

Como cada bulo lleva su técnica, cada respuesta queda registrada como "esta
persona, de esta edad y este país, cayó (o no) en este tipo de manipulación".
De ahí salen el mapa de calor del panel del equipo, el "tu punto débil" de
cada jugador y las cifras agregadas para informes.

## 7. Limitaciones conocidas

- **La técnica la etiqueta el propio modelo.** Se le pide un bulo de un tipo
  concreto y él lo escribe y lo etiqueta. Suele acertar, pero no hay una
  verificación independiente, y un titular puede mezclar dos técnicas (un
  dato inventado que además da miedo). Para informes rigurosos conviene
  revisar a mano una muestra. Con más presupuesto se podría añadir una
  segunda pasada en la que otro modelo clasifique la técnica sin saber cuál
  se pidió, y comparar ambas etiquetas.
- **Los filtros de seguridad dependen en parte del propio modelo** (el campo
  `mentions_real_person`). Son una red razonable, no una garantía. Antes de
  cada lanzamiento o cambio de modelo conviene revisar una muestra de bulos.
- **Las noticias de contexto son por país, idioma y tema, no por edad.**
  Google News no permite filtrar por público, así que la adaptación a cada
  franja de edad la hace el modelo al escribir el bulo, a partir de las
  mismas noticias reales del país.
- **Calidad según el modelo.** Todo lo escribe un solo modelo
  (`quasar-1-2-358b` por defecto). Si se cambia con `AI_MODEL` o entra un
  modelo de respaldo, conviene revisar a mano una muestra de bulos, sobre todo
  en idiomas distintos del inglés.
