# Guía de despliegue: Vercel, Neon y CompactifAI

Esta guía lleva TAIlored de este repositorio a una web pública, paso a paso.
Vercel y Neon caben en sus planes gratuitos; la clave de IA la cede
CompactifAI. Tiempo estimado: 30–45 minutos.

| Servicio | Para qué | Plan |
|---|---|---|
| **Vercel** | Aloja la web y la API, y ejecuta la tarea diaria | Hobby (gratis) |
| **Neon** | Base de datos Postgres | Free |
| **CompactifAI** | Clave de la API de IA que escribe los bulos | Cedida por CompactifAI |

> Las interfaces de estos servicios cambian a menudo. Si un botón no se llama
> exactamente igual, busca la opción equivalente: los pasos de fondo son los
> mismos.

---

## 0. Antes de empezar

Necesitas:

- Acceso a la organización de GitHub `Valencia-Hub-Global-Shapers` con
  permiso sobre el repositorio `tailored`.
- **La clave de CompactifAI**, asociada a una cuenta del hub y no personal.
  Así la clave no depende de una sola persona.
- Un gestor de contraseñas, para guardar la clave de CompactifAI, la contraseña
  del panel y los secretos que vas a generar.

### Genera tres secretos

Vas a necesitar tres textos largos y aleatorios. Genéralos ahora y guárdalos
en el gestor de contraseñas:

| Secreto | Para qué |
|---|---|
| `ADMIN_PASSWORD` | Contraseña del panel del equipo (`/es/admin`) |
| `RATE_LIMIT_SALT` | Clave para convertir las IP en códigos irreversibles |
| `CRON_SECRET` | Protege la tarea diaria para que nadie más pueda lanzarla |

En un terminal (Mac o Linux) puedes generar cada uno con:

```bash
openssl rand -base64 32
```

Si no tienes terminal, usa el generador de contraseñas de tu gestor con al
menos 32 caracteres.

---

## 1. Clave de CompactifAI

CompactifAI nos cede la clave de su API para escribir los bulos. La API es
compatible con la de OpenAI; la documentación está en
**https://docs.compactif.ai**.

1. Consigue la clave a través del contacto del hub con CompactifAI (o en el
   apartado *Get an API key* de su documentación, con la cuenta del hub).
2. Guárdala en el gestor de contraseñas. **Trátala como una contraseña**: no
   la pegues en chats ni en el código.
3. Consulta en las páginas *Pricing* y *Rate limits* de su documentación (o
   en lo acordado con CompactifAI) cuántas peticiones podemos hacer. Lo
   usarás en `AI_DAILY_BUDGET`.

### Cambiar de modelo

Por defecto se usa `quasar-1-2-358b`. Para usar otro modelo del catálogo de
CompactifAI basta con poner su identificador en `AI_MODEL` y redesplegar: no
hay que tocar código. Si quieres respaldo por si el principal falla o deja de
estar disponible, pon una lista separada por comas en `AI_FALLBACK_MODELS`
(por ejemplo `glm-5-4,carina-60b`). Elige modelos marcados con **JSON** en su
catálogo.

---

## 2. Proyecto en Vercel

1. Entra en **https://vercel.com** y regístrate o inicia sesión **con
   GitHub**.
2. Si Vercel te pide instalar su aplicación de GitHub, dale acceso a la
   organización `Valencia-Hub-Global-Shapers` y al repositorio `tailored`
   (es privado, así que hay que darle acceso explícito).
3. Pulsa **Add New… → Project** e importa `Valencia-Hub-Global-Shapers/tailored`.
4. En la pantalla de configuración:
   - **Framework Preset:** Next.js (lo detecta solo).
   - **Root Directory**, **Build Command** e **Install Command:** déjalos por
     defecto.
5. Pulsa **Deploy**. Este primer despliegue funcionará en **modo demo**
   (todavía no hay base de datos ni clave). Es normal: sirve para que exista
   el proyecto y poder conectarle Neon.

> Plan Hobby: Vercel lo ofrece para uso personal y no comercial. Un proyecto
> de voluntariado sin ánimo de lucro encaja, pero si algún día hubiera
> ingresos o patrocinio habría que pasar a Pro.

---

## 3. Base de datos en Neon (desde Vercel)

La forma más sencilla es crear Neon desde el propio Vercel: así la variable
`DATABASE_URL` se configura sola.

1. En el proyecto de Vercel, abre la pestaña **Storage**.
2. Pulsa **Create Database** (o **Browse Marketplace**) y elige **Neon**.
3. Selecciona el plan **Free**.
4. **Región:** elige **AWS Europe Central (Frankfurt)**, `eu-central-1`.
   - Mantiene los datos en la UE, lo que facilita el cumplimiento del RGPD.
   - Coincide con la región de los servidores de Vercel (`fra1`, ya fijada
     en `vercel.json`), así que las consultas son más rápidas.
5. Ponle un nombre (por ejemplo `tailored`) y confirma.
6. En la pantalla de instalación:
   - **Environments:** marca solo **Production** y desmarca **Preview**.
     Deja desactivada la opción de crear una rama de base de datos por
     despliegue (ver el apartado 7).
   - **Custom Prefix:** déjalo vacío si te lo permite. Si no, no pasa nada:
     la web reconoce la cadena de conexión aunque lleve otro nombre (por
     ejemplo `STORAGE_URL`).
   - **Auth** y **Realtime:** déjalos desactivados, no se usan.
7. Comprueba en **Settings → Environment Variables** que han aparecido las
   variables de Neon, con o sin prefijo.

**No tienes que crear tablas a mano.** La primera vez que la web se conecte,
aplicará sola las migraciones de `lib/db/migrations.ts` y las anotará en la
tabla `schema_migrations`.

### Si prefieres crear Neon por tu cuenta

1. Regístrate en **https://neon.tech** y crea un proyecto en la región
   **Frankfurt**.
2. En **Connection Details**, copia la cadena de conexión **con pooling**
   (el host contiene `-pooler`).
3. Pégala en Vercel como variable `DATABASE_URL` (apartado 4).

---

## 4. Variables de entorno en Vercel

En el proyecto: **Settings → Environment Variables**. Añade estas variables
para el entorno **Production**:

| Variable | Valor | Obligatoria |
|---|---|---|
| `DATABASE_URL` | La pone la integración de Neon (puede llevar un prefijo, como `STORAGE_URL`; la web lo detecta) | Sí |
| `AI_API_KEY` | La clave de CompactifAI del paso 1 | Sí |
| `ADMIN_PASSWORD` | El secreto que generaste | Sí, para el panel |
| `RATE_LIMIT_SALT` | El secreto que generaste | Sí |
| `CRON_SECRET` | El secreto que generaste | Sí |
| `NEXT_PUBLIC_SITE_URL` | La URL pública, por ejemplo `https://tailored.vercel.app` | Sí |
| `NEXT_PUBLIC_CONTACT_EMAIL` | El email del hub para temas de privacidad | Recomendable |
| `AI_DAILY_BUDGET` | Tope de peticiones a la IA al día, según lo acordado con CompactifAI, por ejemplo `450` | Recomendable |
| `AI_MODEL` | Déjala vacía (por defecto `quasar-1-2-358b`) o pon otro modelo de CompactifAI | No |
| `AI_FALLBACK_MODELS` | Modelos de respaldo separados por comas, por ejemplo `glm-5-4` | No |
| `AI_API_BASE` | Déjala vacía (por defecto `https://api.compactif.ai/v1`) | No |
| `FAKE_MAX_AGE_DAYS` | Déjala vacía (por defecto 120 días) | No |
| `LEADERBOARD_MIN_PLAYERS` | Déjala vacía (por defecto 5) | No |

Notas:

- `CRON_SECRET`: Vercel la envía sola a la tarea diaria como cabecera de
  autorización. Con ella definida, nadie más puede lanzar esa tarea.
- La URL definitiva la ves en la pestaña **Overview** del proyecto (algo
  como `tailored-xxxx.vercel.app`). Si luego añades un dominio propio,
  actualiza `NEXT_PUBLIC_SITE_URL`.
- **Las variables solo se aplican a despliegues nuevos.** Después de
  añadirlas hay que redesplegar (paso 5).

---

## 4b. Alternativa: hacerlo desde la terminal

Todo lo de los apartados 4 a 6 se puede hacer sin entrar al panel de Vercel.
Necesitas Node.js y haber clonado el repositorio. El CLI de Vercel se ejecuta
con `npx`, no hay que instalar nada. Funciona igual en **Windows (PowerShell)**,
Mac y Linux: no necesita Bash ni WSL.

```bash
npm install
npm run setup:vercel
```

El script, paso a paso:

1. Inicia sesión en Vercel (abre el navegador la primera vez).
2. Enlaza la carpeta con tu proyecto `tailored`.
3. Genera `ADMIN_PASSWORD`, `RATE_LIMIT_SALT` y `CRON_SECRET` y los guarda como
   variables **sensibles** de Production. **Te muestra la contraseña del panel
   una sola vez**: guárdala en el gestor de contraseñas.
4. Te pide la clave de CompactifAI (sin mostrarla en pantalla), la URL pública, el
   email de contacto y el presupuesto diario.
5. Ofrece desplegar a producción y ejecutar la comprobación.

Si una variable ya existe, **no la toca**: puedes volver a ejecutarlo sin
miedo. Los valores no se guardan en ningún archivo.

### Comprobar un despliegue

```bash
npm run check:deploy -- https://TU-URL
```

Comprueba que las páginas responden, que la base de datos contesta, que el
sitio no está en modo demo y que el panel está activado. Si además pones la
contraseña del panel, te dice **qué variables faltan** (solo si están o no
puestas, nunca su valor), qué variable usa para la base de datos, cuántas
migraciones hay aplicadas, qué modelos usa y cuántas peticiones a la IA llevas hoy:

En Mac o Linux:

```bash
ADMIN_PASSWORD='la-contraseña' npm run check:deploy -- https://TU-URL
```

En Windows (PowerShell):

```powershell
$env:ADMIN_PASSWORD = 'la-contraseña'
npm run check:deploy -- https://TU-URL
```

Termina con código de error si algo falla, así que también sirve para
automatizarlo. Añade `--allow-demo` si quieres que el modo demo no cuente como
fallo (por ejemplo, en una prueba previa).

### Otros comandos útiles de Vercel

```bash
npx vercel env ls --environment production     # qué variables hay (sin valores)
npx vercel env add NOMBRE --environment production --sensitive   # añadir una
npx vercel env add NOMBRE --environment production --force       # sustituir una
npx vercel deploy --prod                       # desplegar la carpeta actual
```

La **clave de CompactifAI** es lo único que no se puede crear desde aquí: la
proporciona CompactifAI (ver el paso 1).

## 5. Redesplegar

1. Ve a la pestaña **Deployments**.
2. En el último despliegue, abre el menú **⋯** y pulsa **Redeploy**.
3. Espera a que termine (1–3 minutos).

---

## 6. Comprobar que todo funciona

Haz estas comprobaciones en orden. Si alguna falla, mira el apartado 9.

1. **La web carga:** abre `https://TU-URL/es`.
2. **Ya no está en modo demo:** juega la Edición Diaria. Si aparece un recuadro
   que dice "Modo demo", falta `AI_API_KEY` o no has redesplegado.
3. **Titulares reales:** al responder un titular real debe aparecer el medio
   y el enlace "Leer el original".
4. **Bulos generados:** la primera partida del día en un país tarda unos
   segundos más (se está generando con la IA). Es normal.
5. **Base de datos:** en Neon, abre **SQL Editor** y ejecuta:

   ```sql
   select version, name, applied_at from schema_migrations order by version;
   ```

   Deben aparecer las 4 migraciones. Después:

   ```sql
   select kind, count(*) from items group by kind;
   ```

   Debe haber filas `real` y, tras jugar, también `fake`.
6. **Panel del equipo:** abre `https://TU-URL/es/admin`, entra con
   `ADMIN_PASSWORD` y comprueba que ves tu partida.
7. **Tarea diaria:** en **Settings → Cron Jobs** debe aparecer
   `/api/cron/warm` todos los días a las 00:07 UTC. Puedes lanzarla a mano
   con **Run** y ver el resultado en **Logs**.
8. **Privacidad:** abre `https://TU-URL/es/privacy` y comprueba que el email
   de contacto es el correcto.

---

## 7. Recomendaciones de configuración

### Entornos Preview y Development

Vercel crea un despliegue de "Preview" por cada rama o pull request. Si esos
despliegues usan la misma base de datos y la misma clave que producción:

- Las pruebas escribirían en los datos reales y ensuciarían las métricas.
- Gastarían peticiones de la clave de CompactifAI.

Recomendación: define `DATABASE_URL` y `AI_API_KEY` **solo para
Production**. Los Preview funcionarán en modo demo con una base de datos en
memoria, que es suficiente para revisar cambios de diseño.

### Dominio propio (opcional)

1. **Settings → Domains → Add** y escribe el dominio (por ejemplo
   `tailored.globalshapersvalencia.org`).
2. Sigue las instrucciones de DNS que te da Vercel (normalmente un registro
   `CNAME`).
3. Actualiza `NEXT_PUBLIC_SITE_URL` y redespliega.

### Repositorio público

Si el repositorio pasa a ser público, no cambia nada del despliegue: ningún
secreto está en el código. Comprueba antes que no se ha subido ningún
archivo `.env`.

---

## 8. Límites: qué vigilar

| Servicio | Límite que importa | Dónde mirarlo |
|---|---|---|
| CompactifAI | Peticiones y tokens según el plan acordado | Su panel de uso; o el gráfico "Peticiones a la IA por día" del panel |
| Neon | Almacenamiento y horas de cómputo del plan Free | Panel de Neon, **Usage** |
| Vercel | Invocaciones de funciones y ancho de banda; una tarea programada como máximo al día | Panel de Vercel, **Usage** |

- Neon "duerme" la base de datos tras un rato sin uso. La primera petición
  después tarda alrededor de un segundo más. Es normal.
- Si se agota el presupuesto diario o la IA no responde, el juego no se rompe: reutiliza bulos
  recientes y, en último caso, juega solo con titulares reales hasta el día
  siguiente.

---

## 9. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| Aparece "Modo demo" | Falta `AI_API_KEY` o no se ha redesplegado | Añádela para Production y redespliega |
| "No hemos podido preparar titulares" | Fallo de Google News o de la IA en la primera generación | Mira **Logs** en Vercel y busca líneas `[content]`; vuelve a intentarlo en un minuto |
| El panel dice que está desactivado | Falta `ADMIN_PASSWORD` | Añádela y redespliega |
| Error de conexión a la base de datos | `DATABASE_URL` ausente o mal copiada | Comprueba la variable; debe ser la cadena **con pooling** |
| Los enlaces compartidos muestran otra URL | `NEXT_PUBLIC_SITE_URL` incorrecta | Corrígela y redespliega |
| En los Logs aparece "daily budget spent" | Se alcanzó `AI_DAILY_BUDGET` | Normal en días de mucho uso; súbelo solo si el plan con CompactifAI lo permite |
| En los Logs aparece "quasar… 429" | Límite de peticiones de CompactifAI | El modelo se pausa lo que indique la API y se usan los de respaldo si hay; revisa los límites del plan |
| En los Logs aparece "quasar… 404" | CompactifAI ya no sirve ese modelo | Cambia `AI_MODEL` por otro de su catálogo y redespliega |
| En los Logs aparece "… 401" | Clave de CompactifAI inválida o caducada | Sustituye `AI_API_KEY` y redespliega |
| "Demasiadas peticiones" al jugar | Límites de uso por IP (redes compartidas, como un colegio) | Ajusta `LIMITS` en `lib/ratelimit.ts` si se usa en aulas |

---

## 10. Antes de anunciarlo

- [ ] Revisa a mano una muestra de 20–30 bulos generados (en Neon:
      `select headline, technique from items where kind = 'fake' order by created_at desc limit 30;`).
- [ ] Que alguien con formación legal revise la página de privacidad.
- [ ] Juega una partida en el móvil, en castellano y en inglés.
- [ ] Comprueba que no aparece el recuadro de "Modo demo".
- [ ] Guarda en el gestor de contraseñas del hub: clave de CompactifAI,
      `ADMIN_PASSWORD`, `RATE_LIMIT_SALT` y `CRON_SECRET`.
