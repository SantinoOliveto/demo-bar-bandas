// Markup compartido entre la página (main.ts) y el build (vite.config.ts arma el hero en el HTML con esto).
import { HERO } from './config';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
export const lines = (ls: string[]) => ls.map((l) => `<span class="line"><span>${esc(l)}</span></span>`).join('');

/** El hero va escrito en el HTML: se lee apenas llega, sin esperar al JS. El texto del aviso lo pone main.ts */
export const heroHtml = () => `<div class="step__in hero__in">
        <p class="hero__brand" data-in><span>${esc(HERO.brand)}</span><i aria-hidden="true"></i>${esc(HERO.place)}</p>
        <h1 class="hero__title">${lines(HERO.title)}</h1>
        <p class="hero__text" data-in>${esc(HERO.text)}</p>
        <p class="hero__hint" aria-hidden="true" data-in><span></span></p>
      </div>`;
