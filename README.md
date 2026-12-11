# ekio

**ekio** es la plataforma de entrenamiento de voz en inglés para hispanohablantes. El curso conserva el contenido y los códigos de acceso de la edición impresa WCA Phonics Workbook: los estudiantes llegan desde el libro —físico o e-book— y completan aquí la práctica, la misión LMS y el Voice Lab de cada unidad.

Modelo de pronunciación: **General American**, como las láminas del libro. La voz británica solo existe como botón de comparación en el Laboratorio.

## Lo que replica del libro

- **12 semanas · 12 unidades · 12 insignias · 4 juegos**, en el mismo orden y con los mismos títulos del índice (p. 13).
- **Método ekio Clear Voice**: cada unidad recorre Hear → See → Build → Connect → Prove con los contenidos impresos (fichas de sonido, notas de boca, pares de contraste, frases profesionales, diálogo con huecos, reto Voice Lab y lista de evidencia).
- **Rutas Starter · Core · Pro Voice** (p. 10): cambian la dificultad y el ritmo de la práctica.
- **Licencia y acceso del estudiante** (p. 2): código `WCA-XXXX-XXXX` con verificación offline, cohorte e instructor.
- Los códigos `WCA-` y los archivos de respaldo anteriores siguen funcionando tras el cambio de nombre.
- **Consentimiento de grabación** (p. 11) antes del primer diagnóstico; audiencia 18+.
- **Diagnóstico inicial de voz** (p. 12): tabla de palabras, contrastes, lectura de oraciones y autoevaluación 1–5. Se compara en el **checkpoint de la Semana 6** y en el **proyecto final de la Semana 12** (rúbrica de 5 criterios).
- **Voice Lab**: grabación larga por unidad, guardada en el dispositivo (IndexedDB). Cuenta como evidencia si el audio se guardó y dura lo mínimo (diagnóstico 15 s, unidad 5 s, checkpoint 15 s, proyecto final 30 s). La insignia se desbloquea con la misión Build (≥1 estrella) + la evidencia del Voice Lab.
- **Póster central · los 44 sonidos** (p. 110–111): 24 consonantes y 20 vocales (cortas, largas, diptongos y con R). /ɚ/ aparece dentro de la ficha de /ɝ/. Cada ficha reproduce su audio y abre su práctica.
- **Juegos**: Sopa de sonidos (p. 59), Crucigrama fónico (p. 109), Bingo de sonidos (p. 157) y Ruta de la voz (p. 201), con las cuadrículas, cartillas y consignas del libro.
- **Ruta de certificación** (p. 202): los 7 requisitos con su estado.
- **Audio del curso** pre-renderizado para todas las palabras, frases, diálogos y consignas (565 textos × 2 acentos). Es **audio sintético** (ocho voces generadas con ElevenLabs `eleven_v4`: cuatro por acento), no grabaciones de personas: en la interfaz se llama "audio del curso" o "voz modelo".

## Cómo funciona (y sus límites)

Es una **aplicación que funciona en el navegador**. El progreso y las grabaciones largas viven en el dispositivo; la única llamada de voz va al endpoint propio de transcripción.

- Todo el progreso vive en el navegador del estudiante (`localStorage`, clave `wca_phonics_state_v2`, con copia automática y punto de restauración antes de cada importación). Las grabaciones largas viven en IndexedDB.
- **Las grabaciones largas no se envían a nadie.** El instructor las revisa en clase o a partir del archivo de respaldo que descarga el estudiante (Ajustes → Descargar respaldo, que incluye las grabaciones).
- **Las tomas cortas de pronunciación sí se analizan en el servidor.** El Laboratorio, el Karaoke y los ejercicios de voz envían el audio a `/api/transcribe`, que lo reenvía a Vercel AI Gateway (ElevenLabs Scribe) y devuelve solo el texto. Ekio no almacena ese audio. No hay autoevaluación: la app muestra qué entendió el sistema y compara la transcripción con el modelo.
- Si el estudiante borra los datos del navegador o cambia de dispositivo sin respaldo, pierde su progreso. La app recuerda hacer un respaldo y pide almacenamiento persistente al entrar.
- El código de acceso es una **verificación contra errores de tipeo, no un candado**: el algoritmo viaja con la app. Un control real (códigos revocables, un solo uso) necesita un servidor.
- Funciona sin conexión después de la primera visita (service worker en `public/sw.js`): la interfaz, las fuentes y cada clip ya escuchado quedan guardados.
- El análisis de pronunciación funciona en cualquier navegador con micrófono y MediaRecorder: la transcripción ocurre en el servidor, no en el navegador. Si el servicio no responde, la app pide otra toma; nunca pide al estudiante que se puntúe a sí mismo.

## Stack

Vite 8 · React 19 · TypeScript · CSS plano · lucide-react. Sin router ni librería de estado. Fuentes autoalojadas (Figtree, Montserrat, Noto Sans; licencia SIL OFL) en `src/assets/fonts`. La interfaz y los audios del curso se sirven desde el mismo sitio; solo las tomas de pronunciación salen a Vercel AI Gateway para transcribirse.

## Comandos

```bash
npm install
npm run dev              # http://127.0.0.1:5173
npm run build            # type-check + bundle de producción (dist/)
npm run check            # todo lo que corre la integración continua
npm test                 # pruebas unitarias (node:test)
npm run lint
npm run sessions:check   # construye miles de sesiones y falla ante un ejercicio roto
npm run pronunciation:check   # fija el comportamiento del evaluador de pronunciación
npm run codes -- 30 2026-A    # genera 30 códigos de acceso para una cohorte (CSV)
npm run audio:build      # actualiza el manifiesto y lista los clips que falten (el render se hace en ElevenLabs; ver "Audio del curso")
npm run audio:check      # verifica, sin escribir, que el manifiesto esté al día y no falte ningún clip
npm run audio:coverage   # audita que todo ejercicio posible tenga su audio
```

Requiere Node 24 o superior.

## Audio del curso

El manifiesto (`scripts/audio-manifest.json` y `src/data/audio-manifest.ts`) lista cada texto que la app puede decir y le asigna un narrador. Reparto de voces: palabras con dos voces ancla por acento y frases con las cuatro.

| Acento | Voces (en orden de reparto) |
| --- | --- |
| US | Bella, Christian, Matilda, Bill |
| GB | Alice, Daniel, Lily, Adam |

Cada clip debe existir en `public/audio/us/<slug>.mp3` y `public/audio/gb/<slug>.mp3` (CI lo exige con `npm run audio:check`). Para añadir o cambiar textos:

1. `npm run audio:build` regenera el manifiesto e imprime cuántos clips faltan por acento.
2. Agrupa los textos pendientes por voz en tandas de unos 30–40 elementos y genéralas en ElevenLabs con el modelo `eleven_v4`, separando los elementos con la etiqueta ` [long pause] `. Cada tanda es una sola locución; no repitas una generación para "reintentar" (se cobra de nuevo).
3. Corta cada tanda en clips con `python3 -I scripts/audio-pack.py tanda.mp3 items.json public/audio/<acento>` (`items.json` es `[{"file": "<slug>", "text": "..."}]` en el orden hablado; un elemento puede llevar `"tempo": 0.9` para frenar solo esa frase). El script detecta los silencios, exige que el número de clips coincida con el de elementos, nivela a −19 LUFS y codifica mono a 80 kb/s.
4. `npm run audio:check` y `npm run audio:coverage` confirman que no falta nada.

Los cuatro textos con notación especial (`going to → gonna`, `turn on → tur‿non` y los diálogos con `[tu nombre]`) se narran con una versión hablada equivalente (p. ej. "Alex" en lugar de `[tu nombre]`).

## Despliegue

`npm run build` genera un sitio estático en `dist/`. El análisis de voz necesita además la función serverless `api/transcribe.ts`; en Vercel se despliega automáticamente desde la carpeta `api/` y se autentica con el token OIDC del proyecto. En desarrollo local, ejecuta `vercel dev` o define `AI_GATEWAY_API_KEY` para que el endpoint funcione. Hay que respetar estas cabeceras (ya incluidas en `public/_headers` para Netlify y Cloudflare Pages, y en `vercel.json` para Vercel):

- `Content-Security-Policy: default-src 'self'; …` (ver `public/_headers`): la app no carga nada de otros dominios.
- `Permissions-Policy: microphone=(self)`: sin esto el Voice Lab no puede grabar.
- `Cache-Control`: `no-cache` para `/`, `/index.html`, `/sw.js` y `/manifest.webmanifest`; `immutable` para `/assets/*` (nombres con hash).
- HTTPS obligatorio (el micrófono y el service worker no funcionan en HTTP, salvo en `localhost`).
- La app vive en una sola URL (`/`): no hay rutas que configurar en el servidor.

En otros servidores (Nginx, Apache, S3 + CloudFront) hay que traducir esas mismas reglas.

### AWS (S3 + CloudFront)

Se puede publicar `dist/` en un bucket S3 **privado**, servido por CloudFront mediante Origin Access Control (OAC) y HTTPS. Configura un dominio con ACM (certificado en `us-east-1`) y Route 53 si corresponde. En CloudFront aplica las cabeceras CSP y Permissions-Policy de `public/_headers`, y políticas de caché: HTML, `sw.js` y manifiesto sin caché persistente; `/assets/*` inmutable; `/audio/*`, `/brand/*` e `/img/*` con caché de medios. Conserva la respuesta 206/solicitudes Range para audio. No habilites el acceso público directo al bucket.

### Subdominio de la WCA (Vercel)

El Hub de la academia ya vive en Vercel (`wcahub.vercel.app`) y el dominio previsto es `worldconnectacademy.com`. Para publicar esta app aparte, con su propio repositorio:

1. Crear un repositorio privado (por ejemplo `wca-phonics-hub`) y subir este proyecto.
2. En Vercel: **Add New → Project → Import Git Repository**, con *Framework Preset* Vite, *Build Command* `npm run build` y *Output Directory* `dist`.
3. En **Settings → Domains**, añadir `phonics.worldconnectacademy.com` (o el subdominio que se elija).
4. En el DNS del dominio, crear el registro que indique Vercel: normalmente `CNAME phonics → cname.vercel-dns.com`.
5. Esperar la verificación y el certificado HTTPS (automático). El micrófono y el service worker exigen HTTPS.

No hace falta tocar el proyecto del Hub: cada app es un proyecto de Vercel independiente y el subdominio solo cambia el DNS.

## Pendiente del propietario antes de abrir al público

- **Licencia del audio**: los clips se generaron con ElevenLabs (`eleven_v4`) con una cuenta de pago. El propietario confirmó (11 dic 2026) que la licencia de pago permite el uso comercial, incluidas las voces de biblioteca del reparto (Christian, Bill, Adam y las demás). Si se cambia de plan o de voz, vuelve a confirmarlo.
- **Términos de uso y aviso de privacidad** revisados por un abogado (el texto de privacidad de la app describe el funcionamiento local, pero no sustituye un documento legal).
- **Derechos del contenido** "Basado en Fonética del Inglés para Hispanohablantes" (créditos en Ajustes).
- **Control de acceso real** (opcional): requiere un servidor que valide y revoque códigos.

## Dónde está cada cosa

- `src/data/curriculum.ts` — las 12 unidades del libro (fichas Hear, notas See, palabras, pares, frases Connect, diálogos, misión LMS, reto Voice Lab), los 44 sonidos del póster y el vocabulario extra para practicar los sonidos que ninguna unidad trabaja.
- `src/data/book.ts` — método, rutas, consentimiento, diagnóstico, rúbrica, insignias y certificación.
- `src/data/games.ts` — los 4 juegos (cuadrícula de la sopa, crucigrama, cartillas del bingo, ruta de la voz).
- `src/lib/engine.ts` — constructor de ejercicios (20 tipos, incluidos contar sonidos, sílabas, con/sin voz, e muda, -ed, acento, énfasis, entonación, conexión y reducciones), XP, insignias, Voice Lab y juegos.
- `src/lib/pronunciation.ts` — evaluador de la transcripción del servidor (homófonos, fonemas, vocal equivocada) y limpieza de eventos del proveedor.
- `api/transcribe.ts` — función de Vercel que transcribe una toma con AI Gateway; no guarda audio ni recibe la palabra objetivo.
- `src/lib/access.ts` — validación y generación de códigos de acceso.
- `src/lib/storage.ts`, `src/lib/backup.ts` — guardado, saneamiento de datos, respaldo e importación.
- `src/lib/vault.ts` — bóveda IndexedDB de grabaciones.
- `src/screens/` — Onboarding, Diagnostic, Home, Map (ruta + ficha de 5 pasos), Lesson (Build), VoiceLab (Prove), Poster, Games, Practice, Flashcards, Progress, Lab, Results.
- `tests/` — pruebas unitarias; `scripts/` — verificaciones y generación de audio y códigos.
