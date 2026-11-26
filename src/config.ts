// ============================================================================
//  CONTENIDO DEL SITIO. Todo lo editable está acá: WhatsApp, agenda, carta, FAQ.
//  Las bandas, precios, políticas y testimonios son ficticios (demo).
// ============================================================================

// ⚠️ PLACEHOLDER: reemplazar por el número real. Formato internacional sin "+", espacios ni guiones.
// Ej. Argentina celular: 54 9 11 XXXX XXXX → "5491100000000"
export const WHATSAPP_NUMBER = '5491100000000';

export const BAR = {
  name: 'Whiskey',
  tagline: 'Resto bar · Castelar',
  address: 'Carlos Casares 970, Castelar',
  mapsUrl: 'https://maps.google.com/?q=Carlos+Casares+970,+Castelar,+Buenos+Aires',
  hours: 'Jueves a sábado, desde las 20',
};

/** Redes del bar (footer). ⚠️ PLACEHOLDERS: poner las URLs reales.
 *  Instagram y WhatsApp se muestran siempre (WhatsApp usa WHATSAPP_NUMBER); el resto, solo si tiene URL. */
export const SOCIAL: Record<'instagram' | 'youtube' | 'spotify' | 'tiktok' | 'facebook', string> = {
  instagram: 'https://www.instagram.com/',
  youtube: '',
  spotify: '',
  tiktok: '',
  facebook: '',
};

/** Mensajes de WhatsApp prearmados */
export const MESSAGES = {
  /** Reserva para una noche de la agenda */
  show: (title: string, when: string, time: string) =>
    `Hola Whiskey! Quiero reservar mesa para ${title}, el ${when} a las ${time}. Somos __ personas.`,
  general: 'Hola Whiskey! Quiero reservar una mesa. ¿Qué fechas tienen libres?',
  privado: 'Hola Whiskey! Quiero consultar por un cumpleaños o evento privado. La fecha que tengo en mente es __ y seríamos __ personas.',
};

export const waLink = (text: string) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

// ---------------------------------------------------------------------------
// TEXTOS DE LOS PASOS (el orden de los pasos lo da index.html: cada <section data-step>)
// ---------------------------------------------------------------------------
export const HERO = {
  brand: 'Whiskey Resto Bar', place: 'Castelar',
  title: ['Acá las bandas', 'suenan de cerca.'],
  text: 'Carlos Casares 970. Música en vivo, y la mesa más lejos del escenario está a pocos pasos.',
};
/** Propuesta de valor: un solo paso con cuatro productos. Mientras está en pantalla, la cámara recorre el escenario. */
export const PITCH = {
  label: 'La casa',
  title: ['Venís por la banda.', 'Te quedás por todo lo demás.'],
  items: [
    { title: 'Música en vivo', text: 'Bandas de verdad, con un sonido que se banca el doble bombo.' },
    { title: 'Todo tipo de eventos', text: 'Stand-up, teatro, festivales y ciclos culturales. Cambia la luz y arranca otra función.' },
    { title: 'Tragos', text: 'Con ese nombre, el whisky no podía fallar. Y la tirada sale bien fría.' },
    { title: 'Comida', text: 'Hamburguesas en serio y picadas que aguantan hasta el último tema.' },
  ],
};
export const MESA = {
  label: 'Tu mesa y tu fecha',
  title: ['Te guardamos la mesa.', 'O el lugar entero.'],
  text: 'Reservá para la próxima fecha, o festejá acá tu cumpleaños o tu evento. Lo arreglamos por WhatsApp.',
};

// ---------------------------------------------------------------------------
// RECORRIDO DE CÁMARA: un plano por paso (clave = id del paso en index.html).
// shot: plano en SHOTS (models/stage.ts). dim/blur: cuánto se atenúa la escena detrás del texto (0..1).
// beam: fuerza de los haces. cool: 0 ámbar → 1 luz fría. poster: render que se ve sin 3D.
// focus / focusP: dónde cae el punto de mira en pantalla (0..1, x/y) en horizontal y en vertical;
// sirve para dejar libre la zona del texto. Si es una lista, la cámara la recorre mientras dura el paso.
// ---------------------------------------------------------------------------
type F = [number, number];
const look = (shot: string, dim: number, blur: number, beam: number, cool: number, poster: string, focus: F = [0.5, 0.5], focusP: F = [0.5, 0.5]) =>
  ({ shot, dim, blur, beam, cool, poster, focus, focusP });
export const JOURNEY = {
  inicio:     look('wide', 0, 0, 1, 0, 'stage-wide'),
  'la-casa': [
    look('drums', 0.22, 0, 1.1, 0, 'stage-drums', [0.5, 0.3], [0.5, 0.2]),
    look('amps', 0.22, 0, 1, 0, 'stage-drums', [0.5, 0.3], [0.5, 0.17]),
    look('mic', 0.22, 0, 1, 0, 'stage-drums', [0.5, 0.3], [0.5, 0.17]),
    look('lights', 0.22, 0, 1.3, 0, 'stage-drums', [0.5, 0.3], [0.5, 0.17]),
  ],
  mesa:       look('out', 0.18, 0, 1, 0, 'stage-wide', [0.64, 0.46], [0.5, 0.3]),
  agenda:     look('agenda', 0.74, 1, 0.8, 0, 'stage-gSign'),
  carta:      look('menu', 0.78, 1, 0.6, 0, 'stage-gPedals'),
  galeria:    look('amps', 0.78, 1, 0.8, 0, 'stage-gCymbal'),
  opiniones:  look('quotes', 0.66, 0.7, 0.7, 0, 'stage-gHead'),
  faq:        look('faq', 0.8, 1, 0.6, 0.2, 'stage-gMixer'),
  reservar:   look('cta', 0.34, 0, 1.25, 0, 'stage-wide', [0.66, 0.46], [0.5, 0.3]),
  datos:      look('footer', 0.5, 0.5, 0.9, 0, 'stage-wide'),
};

// ---------------------------------------------------------------------------
// CARTA (precios en ARS). bg = render de fondo (public/renders/<bg>-<ancho>.webp)
// ---------------------------------------------------------------------------
export const MENU = [
  { id: 'cervezas', title: 'Cervezas tiradas', note: 'Pinta de 500 ml. Hasta las 21, la segunda va a mitad de precio.', bg: 'beer', items: [
    { name: 'Rubia', desc: 'Liviana y bien fría, para la primera banda.', price: 6500 },
    { name: 'Roja', desc: 'Maltosa, con un final a caramelo.', price: 6900 },
    { name: 'IPA', desc: 'Amarga y con mucho lúpulo. La pide el bajista.', price: 7500 },
    { name: 'Porter', desc: 'Negra, con gusto a café tostado.', price: 7200 },
  ] },
  { id: 'tragos', title: 'Tragos', note: 'Con un nombre así, el whisky es de la casa.', bg: 'oldfashioned', items: [
    { name: 'Old fashioned', desc: 'Bourbon, azúcar, amargo de angostura y piel de naranja.', price: 9500, tag: 'el de la casa' },
    { name: 'Whiskey sour', desc: 'Bourbon, limón exprimido en el momento y clara batida.', price: 9500 },
    { name: 'Fernet con coca', desc: 'Lo servimos como lo pedís. Si no decís nada, va 30/70.', price: 6800, tag: 'clásico' },
    { name: 'Negroni', desc: 'Gin, vermut rosso y Campari, en partes iguales.', price: 9000 },
    { name: 'Gin tonic', desc: 'Con pepino o con pomelo, según el día.', price: 8500 },
  ] },
  { id: 'hamburguesas', title: 'Hamburguesas', note: 'Todas vienen con papas rústicas. El pan lo hornea una panadería del barrio.', bg: 'burger', items: [
    { name: 'La Whiskey', desc: 'Doble medallón, cheddar, panceta y cebolla caramelizada al bourbon.', price: 15900, tag: 'la más pedida' },
    { name: 'Clásica', desc: 'Medallón de 180 g, cheddar, lechuga y tomate.', price: 12500 },
    { name: 'Smash doble', desc: 'Dos medallones finos y bien dorados, queso americano y pepinos.', price: 14200 },
    { name: 'Veggie', desc: 'Medallón de lentejas y hongos, alioli de ajo asado.', price: 12900 },
  ] },
  { id: 'picadas', title: 'Picadas y para compartir', note: 'Para la mesa, mientras prueba sonido la primera banda.', bg: 'picada', items: [
    { name: 'Picada para dos', desc: 'Salame, queso, aceitunas, grisines y pan casero.', price: 18000 },
    { name: 'Picada grande', desc: 'Lo mismo pero para cuatro, con jamón crudo y bondiola.', price: 32000, tag: 'para compartir' },
    { name: 'Papas con cheddar', desc: 'Con panceta y verdeo.', price: 9800, tag: 'para compartir' },
    { name: 'Provoleta', desc: 'A la plancha, con orégano y tomates asados.', price: 8900 },
  ] },
];

// ---------------------------------------------------------------------------
// GALERÍA (renders de detalles de la escena)
// ---------------------------------------------------------------------------
export const GALLERY = [
  { src: 'stage-gSign', alt: 'Aro de neón cálido sobre la pared negra del fondo del escenario', caption: 'El aro de la pared del fondo', ratio: '4/3' },
  { src: 'stage-gHead', alt: 'Guitarra eléctrica sunburst entera, apoyada en su pie sobre la tarima', caption: 'La sunburst de la casa', ratio: '3/4' },
  { src: 'stage-gCymbal', alt: 'Platillo de bronce iluminado por un reflector ámbar', caption: 'El crash, antes de la primera banda', ratio: '4/3' },
  { src: 'stage-gPedals', alt: 'Pedalera con pedales de colores y cables sobre la tarima negra', caption: 'Pedalera de un invitado', ratio: '4/3' },
  { src: 'stage-mic', alt: 'Micrófono en su pie apuntando a la tarima con luz cálida de fondo', caption: 'El mic de la voz', ratio: '3/4' },
  { src: 'stage-gKnobs', alt: 'Panel dorado de un amplificador valvular con perillas negras', caption: 'Todo en 6, menos el volumen', ratio: '4/3' },
  { src: 'stage-gMixer', alt: 'Consola de mezcla sobre un rack con luces azules', caption: 'Donde se cocina el sonido', ratio: '4/3' },
  { src: 'stage-drums', alt: 'Batería bordó con el logo de Whiskey en el parche del bombo', caption: 'La batería de la casa', ratio: '4/3' },
];

export const TESTIMONIALS = [
  { quote: 'Fui a ver a una banda que no conocía y me quedé hasta que cerraron. Se escuchaba bárbaro.', who: 'Lucía', where: 'Ituzaingó' },
  { quote: 'Tocamos en marzo con mi banda. Llegamos y estaba todo armado, y el sonidista sabía lo que hacía. Pocas veces nos pasó.', who: 'Martín, bajista', where: 'Morón' },
  { quote: 'La Whiskey con una pinta roja, mirando la batería a dos metros. Ya es nuestro plan de los viernes.', who: 'Caro y Nico', where: 'Castelar' },
];

export const FAQ = [
  { q: '¿Hace falta reservar?', a: 'Para tener mesa, sí. Los viernes y sábados se llena. Escribinos por WhatsApp con la fecha y cuántos son. Sin reserva podés venir igual y quedarte en la barra si hay lugar.' },
  { q: '¿Desde qué edad se puede entrar?', a: 'Mayores de 18, con DNI. Los menores pueden entrar acompañados por un adulto responsable hasta las 23.' },
  { q: '¿Cómo pago la entrada?', a: 'En la puerta, en efectivo o por transferencia. La reserva es para la mesa y te la guardamos hasta media hora después de la hora del show.' },
  { q: '¿Es accesible?', a: 'La entrada y el salón están a nivel de la vereda, y hay un baño adaptado. Si venís en silla de ruedas, avisanos al reservar y te dejamos una mesa con buena vista al escenario.' },
  { q: '¿Hay estacionamiento?', a: 'No tenemos estacionamiento propio. Sobre Carlos Casares se estaciona en la calle; los fines de semana conviene llegar un rato antes.' },
];

export const fmtPrice = (n: number) => '$' + n.toLocaleString('es-AR');
