## Contexto
Seguimos sobre la demo en `/demo-bar-bandas/`. Mismas reglas: nada fuera de esa carpeta, ponytail para ahorrar tokens, humanizer para todos los textos (tono rockero con actitud, rioplatense real, nada de frases de IA), skills de UX/UI y diseño para definir y revisar, y nada genérico: tiene que ser algo increíble.

**Esta ronda es mobile-first.** Revisé todo en mobile (390–430 px de ancho) y es lo que peor quedó, así que el responsive es la prioridad. Igual tiene que quedar perfecto en tablet y desktop, y revisalos.

**Mantené lo que funciona:** el hero tal cual está (compone muy bien), el escenario 3D y su recorrido de cámara, el logo solo en header y bombo, el copy en general, y el estilo de la Carta (estructura, tono, etiquetas).

## 1. Navegación por pasos (cambio estructural)
Hoy el scroll es libre y suelto: el texto del paso anterior se mezcla con el nuevo, sin fade (en el paso de "Música en vivo" se ve debajo del header el texto del hero). Quiero que la página funcione **por pasos**:
- Cada sección es un paso que ocupa exactamente la pantalla (`100dvh`). **Un gesto (swipe, rueda, flecha, PageDown o espacio) = un paso.** Snap estricto: nunca se queda a medias entre dos pasos, y un solo swipe con inercia no puede saltar dos.
- **Transiciones fluidas, sin mezcla:** el texto saliente hace fade-out (con un leve desplazamiento) antes de que entre el nuevo; nunca coexisten dos textos. Duración entre 700 y 1000 ms, easing cuidado (nada lineal). La cámara 3D se mueve durante la transición y el contenido nuevo entra cuando la cámara llega.
- **Nada se estira:** si el contenido de un paso no entra en la pantalla (carta, agenda, FAQ), la página no crece: se resuelve con scroll interno dentro del paso o con paginación interna. Mientras haya scroll interno disponible, el gesto mueve el contenido; recién en el borde dispara el paso siguiente.
- **Header:** nunca pisa el contenido. Hoy el logo y el botón se superponen con los títulos (Agenda, Carta, Galería, Opiniones). Cada paso arranca debajo del header (alto del header + safe-area), y en las listas con scroll interno, un fundido en el borde superior.
- Indicador de progreso discreto (puntos o barra fina lateral), navegación por teclado, deep links por paso (`#agenda`, `#carta`), foco gestionado al cambiar de paso, cada paso como región con `aria-label`. Con `prefers-reduced-motion`: crossfade sin movimiento de cámara.
- La implementación es libre (GSAP Observer con un timeline por paso, o scroll-snap nativo con scrub). Elegí la que mejor funcione en iOS Safari y Android Chrome, con la barra de URL dinámica y el rebote de overscroll, y justificala en una línea.

## 2. Orden de los pasos
1. Hero
2. Propuesta de valor (un solo paso)
3. Tu mesa y tu fecha
4. Agenda
5. Carta
6. Galería
7. Opiniones
8. FAQ
9. Cierre (CTA final + footer)

## 3. Hero
Está perfecto. Solo sumá el **nombre del bar en texto** ("Whiskey Resto Bar"), además del logo, sin tocar la composición ni competir con el titular (por ejemplo, integrado en la línea superior o como wordmark tipográfico arriba del titular). También en el `<title>`, la meta description y los `aria-label`.

## 4. Propuesta de valor: un solo paso
Hoy son siete pasos (música, amplis, voz, luz, no solo bandas, barra, cocina) y cada uno parece una prueba de valor. Pasa a ser **un solo paso**:
- Cuatro productos juntos en una pantalla: **Música en vivo**, **Todo tipo de eventos** (stand-up, teatro, festivales, cultural), **Tragos** y **Comida**. Cada uno con un título corto y una línea. Reescribí y compactá el copy actual, mismo tono, y que entre completo en una pantalla de mobile sin scroll.
- Entran con un stagger suave (fade + desplazamiento corto), no uno por scroll.
- **La cámara hace el trayecto suave por el escenario detrás durante ese único paso** (batería, amplis, micrófono, luces), sin cambiar el texto. El recorrido y la info que hoy funcionan se conservan, comprimidos.
- Sacá las referencias a "movés el mouse" (en mobile no existe) y la jerga técnica ("PAR"). Si querés mantener la interacción de luz en desktop, que el copy se adapte al dispositivo.
- Nada de referencias al tamaño del local.

## 5. Tu mesa y tu fecha
Queda como paso propio, con su copy y sus dos botones. Ajustá el responsive y la tipografía al nuevo sistema (punto 11).

## 6. Agenda (responsive roto y estilo genérico)
Lo que vi en mobile:
- El calendario **desborda el ancho**: solo se ven LUN a JUE, los chips de filtro y el texto "Deslizá para cambiar de mes" quedan cortados.
- El panel es muy translúcido y deja ver la batería y la guitarra detrás, se pierde la legibilidad.
- El header pisa el título.
- El estilo se siente de componente de librería.

Qué quiero:
- **Mobile-first:** los 7 días entran completos en el ancho, sin scroll horizontal, con celdas táctiles de 44 px o más. Chips de filtro en una fila bien resuelta (scroll horizontal con fundido o wrap), sin cortes.
- **Todo el paso en una pantalla:** encabezado del mes, filtros y grilla. Al tocar un día se abre la ficha como bottom sheet (con handle y gesto para cerrar), y en desktop como panel lateral.
- **Fondo del panel casi opaco**, y la escena detrás atenuada y desenfocada en este paso. Nada de objetos 3D viéndose a través del calendario.
- **Estilo propio:** replanteá el diseño. La referencia es una cartelera o un ticket real, no cards de SaaS. Ideas, no obligatorias: números condensados, líneas finas ámbar tipo planilla de cartelera, un indicador de forma distinta por tipo de evento, transición de mes con deslizamiento, día seleccionado con un foco de luz ámbar. Pasalo por los skills de diseño.
- Se mantiene todo lo ya definido: tipos de evento, ficha completa, links, entrada, WhatsApp prellenado, .ics, URL compartible, datos listos para backend.

## 7. Carta
Es lo que más me gusta, así que no cambies su estructura ni su estilo. Problemas:
- **Los renders (pinta, hamburguesa, tabla) tienen demasiado protagonismo.** En mobile son enormes y en laptop también. Tienen que ser **fondo decorativo**: mucho más chicos, recortados contra un costado o una esquina, con baja opacidad y un leve desenfoque, nunca debajo del bloque de texto ni de los precios. El texto y los precios cumplen contraste AA en todo momento.
- **Mejorá los modelos de la hamburguesa y de la tabla de picada, se ven raros.** Hamburguesa: pan con domo suave y semillas bien distribuidas y del tamaño correcto, medallón con textura de carne y borde irregular, queso derretido con caída natural, lechuga ondulada, tomate con translucidez, sombras de contacto entre capas. Tabla: madera con veta y bordes biselados, quesos con cortes reconocibles, fiambres con forma creíble, aceitunas con brillo correcto, grisines y pan con textura. La pinta también: vidrio y espuma creíbles. Que parezcan render de producto.
- **Layout en un paso:** la navegación de categorías hoy ocupa media pantalla en vertical. Pasala a tabs o un selector compacto, con la lista scrolleable dentro del paso.

## 8. Galería
Carrusel en un solo paso: una imagen por vez, swipe con snap, indicadores, flechas en desktop y teclado, caption corto. No una lista vertical larga. Corregí la exposición del render del aro, que sale con el blanco quemado, y revisá los encuadres (la guitarra sale recortada).

## 9. Opiniones
Compactalo en un solo paso: un testimonio por vez en carrusel o rotación suave (pausa al tocar, controles visibles, respeta reduced-motion). Alineación consistente (hoy alternan izquierda y derecha) y el objeto de fondo bien atenuado para que se lea. Sacá las referencias al tamaño del local ("para un lugar de este tamaño").

## 10. FAQ y cierre
- **FAQ:** un paso, acordeón compacto con scroll interno si hace falta (reservas, edad mínima, entradas, accesibilidad, estacionamiento).
- **Cierre:** un paso final con el CTA de reserva a WhatsApp y el footer integrados (dirección Carlos Casares 970, redes, créditos). Más breve que "Tu mesa y tu fecha", sin repetir su copy.

## 11. Textos y tipografía
Los textos se leen baratos. Lo que molesta: el estilo tipográfico (se siente genérico), el contraste sobre la escena y el header que los pisa.
- **Estilo:** hoy es siempre lo mismo: etiqueta ámbar chica con línea, título bold apretado y párrafo gris. Replanteá el sistema con una jerarquía cuidada y propia: escala fluida con `clamp`, titulares con más presencia y mejor tracking, etiqueta más legible, cuerpo de 17 px o más en mobile con line-height de 1.45 a 1.55. Que cada paso tenga una composición pensada y no el mismo molde repetido.
- **Contraste:** AA (4.5:1 o más) medido contra la escena real de cada paso. Scrims con degradé suave, sin bordes duros ni rectángulos visibles (hoy se nota el borde del bloque oscuro detrás del texto en varios pasos). La cámara compone dejando una zona libre para el texto, y no hay texto sobre objetos brillantes.
- **Header:** ver punto 1.

## 12. Pulido del 3D
Qué se ve mal hoy: bloom que quema los blancos (bombo y aro), conos de luz que parecen triángulos planos de bordes duros, sombras débiles o ausentes, piso con un patrón poco natural, un objeto borroso sin sentido abajo a la derecha en el paso de la barra, una caja negra en medio del escenario y la hamburguesa recortada contra el borde.
- **Iluminación y sombras:** shadow maps suaves con buena resolución, sombras de contacto y oclusión ambiental, tone mapping filmico (ACES o AgX) con exposición controlada, color management correcto, bloom contenido (umbral alto, intensidad baja) sin quemar, environment map para reflejos, materiales PBR con roughness y metalness variados, antialiasing.
- **Luces volumétricas** con falloff suave, ruido e interacción con el humo, no triángulos planos. Polvo y humo más sutiles y con profundidad. Piso con reflejo suave y roughness variable. Viñeta y grano livianos.
- **Encuadres por aspecto:** pensá cada plano para pantalla vertical. El sujeto va en el tercio superior o central y queda una zona libre abajo para el texto. Hoy el ampli de "Los amplis" queda cortado a la derecha. FOV y posición de cámara según la relación de aspecto.
- 60fps en mobile: dpr limitado, calidad adaptativa, transiciones sin jank.

## 13. Verificación
- Probá en 360×740, 390×844, 430×932, tablet (768 y 1024) y desktop (1440). Emulá iOS Safari y Android Chrome, incluida la barra de URL dinámica.
- Capturas de cada paso y de **un frame intermedio de cada transición**, para comprobar que no hay textos mezclados.
- Revisá que no haya overflow horizontal en ningún paso (`scrollWidth <= innerWidth`), que no aparezcan líneas finas verdosas en los bordes laterales, que el canvas cubra siempre el viewport y que el header no pise nada.
- Consola sin errores, 60fps, Lighthouse en desktop > 90.
- Actualizá el README: cómo agregar o reordenar pasos, cómo tocar el recorrido de cámara y el sistema tipográfico.
- Resumen final corto: qué cambiaste, qué asumiste, qué mejorarías.
