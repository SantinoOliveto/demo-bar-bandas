// Tokens de movimiento para GSAP. Son los mismos que las variables --ease-* y --dur-* de src/styles/main.css:
// si cambiás uno, cambiá el otro.
export const EASE = {
  out: 'expo.out', // --ease-out: entradas y respuesta a la interacción
  io: 'power3.inOut', // --ease-io: cámara, desplazamientos y fundidos de escena
  in: 'power2.in', // --ease-in: salidas
} as const;

export const DUR = {
  fast: 0.2, // --dur-fast
  base: 0.4, // --dur-base
  med: 0.6, // --dur-med
  slow: 0.9, // --dur-slow: viaje de cámara entre pasos
  intro: 1.2, // --dur-intro: entrada al terminar el loader
} as const;

/** Escalonado entre elementos que entran juntos */
export const STAGGER = 0.06;
