# Whiskey · demo de sitio para un bar con escenario

Landing de una sola página para **Whiskey Resto Bar (Carlos Casares 970, Castelar)**. El escenario 3D, modelado por código a partir de `reference/fotobar.jpeg`, es el fondo fijo de toda la página. La página funciona **por pasos**: cada sección ocupa la pantalla y un gesto (rueda, swipe, flecha, AvPág o espacio) pasa al siguiente mientras la cámara viaja a otra toma. Las imágenes son renders generados por código: no hay fotos de stock.

Los artistas, precios, testimonios y políticas del FAQ son **inventados** para la demo.

## Correrlo

```bash
npm install
npm run dev            # http://localhost:5173
npm run build          # genera dist/
npm run preview        # sirve dist/ en http://localhost:4173
npm run check:agenda   # self-check de la lógica de la agenda (fechas, validación, .ics)
npm run shots -- out/  # con npm run dev andando: capturas de cada paso y de cada transición en 6 tamaños + chequeos
```

Requiere Node 20 o superior (22.18+ para `check:agenda`, que corre TypeScript directo). La carpeta es autocontenida.

## Qué editar y dónde

| Quiero cambiar… | Archivo |
|---|---|
| **Número de WhatsApp** (placeholder `5491100000000`) | `src/config.ts` → `WHATSAPP_NUMBER`. Formato internacional sin `+`, espacios ni guiones |
| Mensajes prearmados de WhatsApp (mesa, cumple/evento, reserva de una noche) | `src/config.ts` → `MESSAGES` |
| Textos del hero, "La casa" y "Tu mesa y tu fecha" | `src/config.ts` → `HERO`, `PITCH`, `MESA` |
| Recorrido de cámara, luz y atenuado por paso | `src/config.ts` → `JOURNEY` (y los planos en `SHOTS` de `src/models/stage.ts`) |
| Redes del footer (placeholders) | `src/config.ts` → `SOCIAL`. Instagram y WhatsApp se muestran siempre (WhatsApp usa `WHATSAPP_NUMBER`); YouTube, Spotify, TikTok y Facebook, solo si tienen URL |
| Logo | `public/logo.png`. Va en el header, en el parche del bombo y en el footer |
| Agenda | `public/data/shows.example.json` (o una API: ver más abajo) |
| Carta, precios y etiquetas ("la más pedida"…) | `src/config.ts` → `MENU` (`tag` es opcional) |
| Galería, testimonios, FAQ, dirección, horarios | `src/config.ts` |
| Colores, tipografías, espaciados | `src/styles/main.css` → variables en `:root` (`--amber` es el único acento) |

## Pasos

El documento no scrollea. `index.html` tiene un `<section data-step>` por paso y **el orden del HTML es el orden de la página**:

1. Inicio · 2. La casa · 3. Tu mesa y tu fecha · 4. Agenda · 5. Carta · 6. Galería · 7. Opiniones · 8. Preguntas · 9. Reservar (CTA final) · 10. Dónde y cuándo (footer)

- **Reordenar:** mové el `<section>` en `index.html`. El indicador lateral, los links `#id` y la cámara se adaptan solos.
- **Agregar un paso:** sumá `<section class="step" id="nuevo" data-step aria-label="Nombre">` con su contenido adentro de un `<div class="step__in">`, y una entrada `nuevo` en `JOURNEY`. Marcá con `data-in` lo que tiene que entrar con stagger.
- **Si el contenido no entra:** poné la lista dentro de un elemento con `data-scroll` (clase `.scroll` para el fundido en los bordes). El gesto mueve esa lista y recién en el borde, con un gesto nuevo, cambia de paso. Si un paso entero no entra, scrollea adentro como último recurso.
- **Navegación:** `src/steps.ts`. Rueda y trackpad (un gesto = un paso, la inercia no salta dos), swipe vertical, flechas, AvPág/RePág, espacio, Inicio/Fin y los links `#agenda`, `#carta`, etc. Los controles con teclas propias (calendario, pestañas, carrusel) llevan `data-keys-local`.
- **Por qué un controlador propio y no scroll-snap nativo:** con el documento quieto, la barra de URL de iOS y Android no se mueve y no hay rebote, y el snap nativo no garantiza un paso por gesto con inercia ni sabe esperar al scroll interno.
- **Transición** (`transition()` en `src/main.ts`, ~1 s): sale el texto (fade y un leve desplazamiento, 0,32 s), la cámara viaja (0,95 s) y el texto nuevo entra con stagger cuando la cámara llega. Nunca hay dos textos en pantalla a la vez. Con `prefers-reduced-motion` es un fundido sin movimiento de cámara.
- Accesibilidad: cada paso es una región con `aria-label` y recibe el foco al llegar; los pasos ocultos son `inert`. La URL queda como `#id` del paso.

## El recorrido de cámara

Hay un solo `<canvas>` fijo detrás de todo (`.stage`). Cada paso tiene una toma en `JOURNEY` (`src/config.ts`). Al cambiar de paso, el 3D congela la toma actual y la mezcla hacia la nueva. Si un paso trae una lista de tomas (como "La casa"), la cámara las recorre ida y vuelta mientras el paso está en pantalla.

| Paso | Toma (`SHOTS`) | Luz | Atmósfera |
|---|---|---|---|
| Inicio | `wide`: la sala completa | PAR ámbar | Limpia |
| La casa | `drums` → `amps` → `mic` → `lights`, en loop lento | Haces fuertes | Velo leve; degradé abajo para el texto |
| Tu mesa y tu fecha | `out`: plano abierto desde el fondo | Ámbar | Limpia, sujeto corrido a la derecha (arriba en vertical) |
| Agenda | `agenda`: pared con el aro | Suave; al abrir una noche toman el color del tipo de evento | Velo fuerte y desenfoque |
| Carta | `menu`: picado hacia el techo | Baja | Velo fuerte y desenfoque |
| Galería | `amps` | Baja | Velo fuerte |
| Opiniones | `quotes`: guitarra | Baja | Velo fuerte |
| Preguntas | `faq`: consola | Algo fría | Velo fuerte y desenfoque |
| Reservar | `cta`: de frente, todo encendido | Haces fuertes | Degradé abajo para el CTA; en touch, un haz se posa sobre el botón |
| Dónde y cuándo (footer) | `footer`: la barra de PAR desde abajo | Un haz cae sobre el logo | Velo medio |

**Cómo tocarlo**

- **Mover una toma:** `SHOTS` en `src/models/stage.ts` (`pos`, `look`, `fov`; metros, la tarima mide 0,42 m).
- **Luz y atenuado de un paso:** su entrada en `JOURNEY`. Los parámetros de `look()` son:
  - `dim` y `blur`: velo y desenfoque, de 0 a 1 (el blur es solo en desktop)
  - `beam`: intensidad de los haces
  - `cool`: 0 es ámbar y 1 es luz fría
  - `poster`: el render que se ve sin 3D
  - `focus` / `focusP`: dónde cae el punto de mira en pantalla (0..1) en horizontal y en vertical. Sirve para que el sujeto quede arriba en mobile y deje libre la zona del texto.
- **Ver una toma suelta:** con `npm run dev`, abrí `/scripts/render.html?id=stage-<toma>`.

**Calidad y respaldo**

- En desktop la resolución se adapta para sostener 60 fps.
- En mobile se carga una versión liviana del mismo recorrido: sin haces volumétricos, sombras ni bloom, con menos partículas y sin desenfoque (en su lugar el velo es un poco más oscuro).
- Con `prefers-reduced-motion` no se carga el 3D. Cada sección muestra su plano fijo (`poster`) y el cambio entre secciones es un fundido. Lo mismo pasa si el equipo no tiene WebGL2.
- El 3D arranca con la primera interacción (o a los 8 s). Mientras tanto se ve `stage-wide`, un render de la misma escena.
- Los pasos miden `100dvh` y el canvas cubre la pantalla visible (`position: fixed; inset: 0`). Como el documento no scrollea, la barra de URL no cambia de tamaño.
- Bloom con umbral alto e intensidad baja (no quema el bombo ni el aro), sombras de 2048 px en desktop, sombras de contacto bajo cada objeto y haces con falloff suave y humo.
- `?no3d` desactiva el 3D. En `npm run dev` también existen `?noshadow`, `?nobloom`, `?nobeams` y `?lite`.

```
src/models/   modelos procedurales (stage.ts arma la sala, las luces y define SHOTS)
src/scene/    hero.ts (render en vivo), path.ts (paradas y muestreo del recorrido), post.ts (bloom)
src/agenda/   core.ts (tipos y lógica pura), repository.ts (datos), ui.ts (calendario y ficha)
```

## Agenda

La agenda muestra música en vivo, stand-up, teatro, festivales y propuestas culturales. Los cumpleaños y eventos privados no van ahí: se consultan desde el bloque "Tu mesa y tu fecha".

- Calendario mensual de lunes a domingo:
  - los días con show llevan una marca ámbar, con forma distinta según el tipo de evento
  - una línea extra indica que hay más de un acto ese día
  - hoy aparece resaltado
- Navegación entre meses con flechas, teclado (flechas, Inicio/Fin, RePág/AvPág) o deslizando.
- Filtros por tipo y, dentro de música, por género.
- Al tocar una noche se abre la ficha: panel lateral en desktop, bottom sheet en mobile. Tiene focus trap, se cierra con Esc y deja el resto de la página como `inert`.
- El link queda en la URL como `#show=<id>` y se puede compartir.
- Botones de la ficha:
  - **Comprar entrada**: solo si hay `url` y no está agotado
  - **Reservar mesa**: WhatsApp con el show, el día y la hora
  - **Agregar a mi calendario**: descarga un `.ics`
- Al abrir una noche, los haces del escenario de fondo cambian al color del tipo de evento.

### Esquema de datos (`src/agenda/core.ts`)

```ts
type EventType    = 'musica-en-vivo' | 'stand-up' | 'festival' | 'teatro' | 'cultural';
type ShowStatus   = 'publicado' | 'borrador' | 'cancelado';      // solo se muestra "publicado"
type TicketStatus = 'disponible' | 'ultimas' | 'agotado' | 'gratis';

interface Show {
  id: string;
  fecha: string;              // ISO con zona de Buenos Aires: "2026-11-27T22:00:00-03:00"
  tipo: EventType;
  estado: ShowStatus;
  titulo: string;
  descripcion?: string;
  participantes: Band[];      // en el orden en que suben (orden de la noche)
  entrada: Ticketing;
}
interface Band {              // banda, comediante, elenco, organizador…
  nombre: string;
  rol: string;                // "Banda", "Abre", "Cierra", "Comediante", "Elenco"…
  genero?: string;            // género o categoría (los de música alimentan el filtro)
  origen?: string;            // ciudad
  descripcion?: string;
  fotos: { url: string; alt: string }[];   // URL relativa o externa
  links?: { instagram?: string; spotify?: string; youtube?: string; tiktok?: string; facebook?: string; soundcloud?: string; bandcamp?: string; web?: string };
}
interface Ticketing {
  precio: number;             // ARS, 0 si es gratis
  estado: TicketStatus;
  url?: string;               // boletería; sin url no aparece "Comprar entrada"
}
```

Si hay más de un show el mismo día, la ficha los muestra en orden de horario.

Cada ítem se valida al cargar (`validateShow`). Los que no cumplen el esquema se descartan con un aviso en la consola y el resto se muestra igual. La agenda tiene estados de carga, error (con reintento y link a WhatsApp) y vacío, por mes o por filtro.

**Datos de ejemplo:** `public/data/shows.example.json` trae 10 eventos publicados, más uno cancelado y un borrador que no se muestran. En lugar de `fecha`, cada ítem usa `offsetDias` + `hora`, y el repositorio local lo convierte en una fecha relativa a hoy para que la demo no quede vieja. Las fotos son renders de la serie, y los links de redes y de boletería apuntan a `example.com`.

### Conectar un backend

La UI solo conoce la interfaz `ShowsRepository` (`src/agenda/repository.ts`):

```ts
interface ShowsRepository {
  getShows(range: { from: Date; to: Date }): Promise<Show[]>;
  getShow(id: string): Promise<Show | null>;
}
```

1. Implementá en tu API:
   - `GET {base}/shows?from=<ISO>&to=<ISO>` → `Show[]`
   - `GET {base}/shows/{id}` → `Show`, o 404 si no existe
2. Creá `.env.local` con `VITE_SHOWS_API_URL=https://api.tu-dominio.com/v1`.
3. Listo: `createShowsRepository()` usa el adaptador HTTP (`createHttpShowsRepository`) en lugar del JSON local. El adaptador valida lo que llega igual que con el JSON.

Si la API necesita autenticación o paginación, se agrega dentro de `createHttpShowsRepository` sin tocar la UI.

## Renders estáticos

Los renders de `public/renders/` salen de los mismos modelos, con luz de estudio ámbar sobre fondo oscuro.

```bash
npm run renders                  # regenera todo (≈2 min)
npm run renders -- beer mic      # solo algunas piezas
```

`scripts/render.mjs` levanta Vite, abre `scripts/render.html?id=<pieza>` en Chrome (Playwright), renderiza al doble de tamaño y exporta WebP en 480/960/1400/1920 px con `sharp`. Los PNG originales quedan en `renders-raw/`, que está ignorado por git.

- **Agregar una pieza:** sumala a `products` en `scripts/render.ts` y a `JOBS` en `scripts/render.mjs`.
- Usa el Chrome instalado (`channel: 'chrome'`). Para usar el Chromium de Playwright: `RENDER_CHANNEL=chromium npm run renders` (antes, `npx playwright install chromium`).

## Sistema tipográfico

Tokens en `:root` de `src/styles/main.css`:

| Uso | Clase / token | Detalle |
|---|---|---|
| Cuerpo | `--fs-body` | 17 px en mobile → 19 px, interlineado 1,5 |
| Etiqueta de sección | `.kicker` | 12,5–14 px, 600, mayúsculas espaciadas, ámbar claro (`--amber-2`) |
| Titular de cartelera | `.poster` | Big Shoulders 800, mayúsculas, condensado |
| Palabra sola enorme | `.display` | "Carta" |
| Titulares narrativos | `.hero__title`, `.mesa__title`, `.cta__title` | Geist 660 con tracking cerrado |

Cada paso tiene su composición: el hero abajo a la izquierda, "La casa" como planilla con renglones finos ámbar, la agenda como ticket de cartelera, la carta en dos columnas, las opiniones de a una, el cierre con un solo CTA, y el footer como último plano: el logo bajo un haz y los datos en renglones finos. Los scrims son degradés a pantalla completa por paso (`.step--x::before`), sin rectángulos visibles.

## Sistema de botones: los controles hablan con la escena

Todos los botones salen de un solo componente, `.btn` en `src/styles/main.css` (bloque "botones"). Casi no tienen forma: una etiqueta, una línea fina ámbar debajo y una lámpara, que es un punto de luz a la izquierda. Usan dos colores, ámbar y blanco cálido, y un solo grosor de línea (1,5 px), sin sombras, texturas ni rellenos.

| Variante | Clase | Uso |
|---|---|---|
| Principal | `.btn` (`.btn--lg` más grande) | Reservar mesa, el CTA final, Comprar entrada. Lámpara encendida a media intensidad en reposo |
| Secundario | `.btn .btn--sec` | Consultar por un cumple o evento, Agregar a mi calendario. Línea más tenue, sin lámpara |
| Header | `.btn .btn--sec .btn--sm` | Reservar, con la etiqueta en ámbar |
| Ícono | `.btn .btn--ico` | Flechas, cerrar, pausa |
| Ícono + nombre | `.btn .btn--link` | Redes en la ficha de la agenda y en el footer, Google Maps |
| Pestaña | `.btn .btn--tab` + `aria-pressed` | Filtros de la agenda. La lámpara de la activa tiene la forma del tipo de evento, y una línea del grupo (`.tabs__beam`) se desliza hasta la pestaña activa |

- **Reposo:** línea tenue y lámpara apagada. En el principal, la lámpara queda encendida a media intensidad.
- **Hover, foco o presión:** la línea se enciende con un pulso que la recorre de izquierda a derecha, la etiqueta gana brillo, la flecha avanza 5 px y aparece detrás una mancha de luz cálida.
- **Presionado:** un destello inmediato, sin transición.
- **Foco por teclado:** además, un contorno de 2 px en blanco cálido con separación.
- **Deshabilitado:** se evita. Si hace falta, la línea y la etiqueta quedan apagadas.
- Áreas táctiles de 48 px. Las animaciones usan solo propiedades registradas (`--lit`, `--glow`) y `transform`, sin saltos de layout. Con `prefers-reduced-motion` no hay pulso ni movimiento: los estados cambian al instante.

### API entre la UI y la escena

`src/scene/stageLight.ts` (la instancia se crea en `src/main.ts`):

```ts
stageLight.focusOn(el, { soft })  // un haz del escenario apunta a `el`; soft = más discreto
stageLight.release(el?)           // lo suelta y el haz vuelve a su reposo
stageLight.rest(el | null)        // reposo del paso: sin control activo, el haz se queda sobre `el`
```

- Cualquier `.btn` la usa solo: con el mouse encima, con foco por teclado o al tocarlo (en touch se suelta a los 0,9 s).
- **Más discreto:** en la ficha de la agenda y en el footer, donde la escena está atenuada.
- **Reposo:**
  - En touch, al entrar a "Tu mesa y tu fecha" o al cierre, el haz se posa sobre el CTA principal.
  - En el footer cae sobre el logo y se mueve a la fila activa.
- **Cómo funciona:** la API escribe la posición del control en pantalla en `StageState.focus`. El 3D (`hero.ts`) proyecta ese punto a la escena, sobre el piso o a la distancia del escenario, y lo interpola en unos 0,4 s. El haz central (`FOCUS_BEAM` en `models/stage.ts`) lo sigue, sube su intensidad y estira el cono hasta donde cae la luz.
- **Rendimiento:** es un solo target interpolado, sin luces nuevas ni materiales recompilados. En mobile, donde no hay haces volumétricos, se dibuja solo el cono de ese haz y solo mientras está activo.
- Con `prefers-reduced-motion` la API no hace nada.
- **Verificación:** `npm run dev` + `node scripts/shots-ui.mjs <carpeta>`. Captura:
  - los botones en cada estado
  - los filtros con el deslizamiento de la pestaña
  - la ficha con los links
  - el footer con el haz sobre el logo y sobre una fila
  - una secuencia de frames del haz yendo al botón de reserva

## Íconos

`src/icons.ts`: SVG inline de línea en una grilla de 24 px, sin pedidos externos. Toman el color del texto (`currentColor`) y se ponen ámbar al activarse. En la ficha, cada participante muestra un `.btn--link` por link cargado (Instagram, YouTube, Spotify, TikTok, Facebook, SoundCloud, Bandcamp o web); si un link no está, no se muestra.

## Accesibilidad

- HTML semántico, skip link y foco visible.
- Calendario con `role="grid"`, navegación por teclado y etiquetas completas por día.
- Ficha como diálogo modal, con focus trap y cierre con Esc.
- Carta con el patrón de pestañas ARIA.
- FAQ con `<details>`.
- Áreas táctiles de 44 px o más y contraste AA sobre la escena, con velo y scrims detrás del texto.

## Créditos

- [three.js](https://threejs.org) (MIT): 3D en vivo y renders
- [GSAP](https://gsap.com) (licencia estándar de GSAP, gratuita)
- [Vite](https://vite.dev) (MIT)
- [Lucide](https://lucide.dev) (ISC): íconos de globo, entrada, pin, reloj, calendario, Instagram, YouTube y Facebook (algunos levemente redibujados)
- Spotify, TikTok, SoundCloud, Bandcamp y WhatsApp: íconos de línea dibujados para este proyecto, en el mismo estilo
- [Geist](https://vercel.com/font) y [Big Shoulders Display](https://fonts.google.com/specimen/Big+Shoulders+Display) (SIL OFL) vía Fontsource
- [Playwright](https://playwright.dev) (Apache 2.0) y [sharp](https://sharp.pixelplumbing.com) (Apache 2.0): pipeline de renders
