// Íconos SVG inline, todos de línea en la misma grilla de 24 px (sin pedidos externos).
// Genéricos (globo, entrada, pin, reloj) e Instagram, YouTube y Facebook: basados en Lucide (ISC).
// Spotify, TikTok, SoundCloud, Bandcamp y WhatsApp: dibujados para este proyecto en el mismo estilo de línea.
const P: Record<string, string> = {
  instagram: '<rect x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M16 11.4A4 4 0 1 1 12.6 8a4 4 0 0 1 3.4 3.4z"/><path d="M17.5 6.5h.01"/>',
  youtube: '<path d="M2.5 17a24 24 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.6 49.6 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24 24 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.6 49.6 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/>',
  facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
  spotify: '<circle cx="12" cy="12" r="10"/><path d="M7 9.6c3.4-1 7.4-.7 10 .9"/><path d="M7.6 12.9c2.9-.8 6-.5 8.2.8"/><path d="M8.2 15.9c2.2-.6 4.5-.4 6.3.6"/>',
  tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.4 2.6 2.4 4.6 5 5"/>',
  soundcloud: '<path d="M11 17h7a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 11 7.6z"/><path d="M8 17v-7"/><path d="M5 17v-5"/><path d="M2 17v-2.5"/>',
  bandcamp: '<path d="M8 6h14l-6 12H2z"/>',
  whatsapp: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z"/><path d="M9 8.5c-.4 2.9 3.6 6.9 6.5 6.5l.9-1.6-2-1-1 .9c-1.2-.5-2.7-2-3.2-3.2l.9-1-1-2z"/>',
  web: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  pin: '<path d="M20 10c0 5-5.5 10.2-7.4 11.8a1 1 0 0 1-1.2 0C9.5 20.2 4 15 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  // tipos de evento de la agenda (misma grilla y trazo). Nota y libro: Lucide (ISC); micrófono de pie, máscaras y
  // banderines: dibujados para este proyecto, pensados para leerse a 14–16 px
  'musica-en-vivo': '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  'stand-up': '<rect x="9" y="2" width="6" height="10" rx="3"/><path d="M6.5 9.5a5.5 5.5 0 0 0 11 0"/><path d="M12 15v5"/><path d="M8 22l4-2 4 2"/>',
  'teatro': '<path d="M10 3.4c3-1.2 8.6-1.2 12 0v6a6 6 0 0 1-7.6 5.8"/><path d="M14.2 7.2h.01"/><path d="M18.6 7.2h.01"/><path d="M14.6 11.4c1.1-.8 2.9-.8 4 0"/><path d="M2 9.4c3-1.2 8.6-1.2 12 0v6a6 6 0 0 1-12 0z"/><path d="M5.6 13.2h.01"/><path d="M10.4 13.2h.01"/><path d="M6 17c1.1 1 2.9 1 4 0"/>',
  'festival': '<path d="M3 21V3"/><path d="M21 21V3"/><path d="M3 5c5.5 3.2 12.5 3.2 18 0"/><path d="M5.4 6.4h3.6L7.2 11.4z"/><path d="M10.2 7.4h3.6L12 12.6z"/><path d="M15 6.4h3.6l-1.8 5z"/>',
  'cultural': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
};
export const LABEL: Record<string, string> = {
  instagram: 'Instagram', youtube: 'YouTube', facebook: 'Facebook', spotify: 'Spotify', tiktok: 'TikTok',
  soundcloud: 'SoundCloud', bandcamp: 'Bandcamp', whatsapp: 'WhatsApp', web: 'Web',
};
export const icon = (name: string, size = 20, cls = '') =>
  `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[name] ?? P.web}</svg>`;
