import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';
import { BAR, SOCIAL, WHATSAPP_NUMBER, MESSAGES, waLink } from './src/config.ts';
import { heroHtml } from './src/markup.ts';

// versiones borrosas (LQIP) de la imagen del hero: las genera npm run hero-shot
const LQIP_FILE = 'src/hero-lqip.json';
const lqip = (): Record<string, string> => (existsSync(LQIP_FILE) ? JSON.parse(readFileSync(LQIP_FILE, 'utf8')) : {});

// URL pública del sitio: la necesitan og:image y og:url (WhatsApp, Instagram, X y Facebook no aceptan rutas
// relativas). Se pasa al hacer el build: SITE_URL=https://tu-dominio npm run build
const SITE = (process.env.SITE_URL ?? '').replace(/\/$/, '');
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** completa %SITE% y los datos estructurados (JSON-LD) en index.html con los datos de src/config.ts */
function seo(): Plugin {
  return {
    name: 'whiskey-seo',
    // pre: los marcadores se completan antes de que Vite procese el HTML (url() de la imagen borrosa inline)
    transformIndexHtml: { order: 'pre', handler(html, ctx) {
      if (!ctx.server && !SITE) console.warn('[seo] Falta SITE_URL: og:image y og:url quedan relativas y la vista previa al compartir no va a salir. Ej.: SITE_URL=https://tu-dominio npm run build');
      const ld = {
        '@context': 'https://schema.org', '@type': 'BarOrPub', name: 'Whiskey Resto Bar',
        description: 'Resto bar con música en vivo de jueves a sábado en Castelar.',
        address: { '@type': 'PostalAddress', streetAddress: 'Carlos Casares 970', addressLocality: 'Castelar', addressRegion: 'Buenos Aires', addressCountry: 'AR' },
        telephone: `+${WHATSAPP_NUMBER}`,
        openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: BAR.schedule.days.map((d) => DAYS[d]), opens: hh(BAR.schedule.open), closes: hh(BAR.schedule.close) }],
        acceptsReservations: true, hasMap: BAR.mapsUrl,
        sameAs: Object.values(SOCIAL).filter(Boolean),
        ...(SITE ? { url: `${SITE}/`, image: `${SITE}/og.jpg` } : {}),
      };
      return html.replaceAll('%SITE%', SITE).replace('%JSONLD%', JSON.stringify(ld).replace(/</g, '\\u003c'))
        // links de WhatsApp ya armados en el HTML: andan antes de que cargue el JS
        .replace(/%WA:(general|privado)%/g, (_, k: 'general' | 'privado') => waLink(MESSAGES[k]))
        // el hero escrito en el HTML (se lee sin esperar al JS) y su imagen borrosa inline
        .replace('%HERO%', heroHtml())
        .replace(/%LQIP:(p|l)%/g, (_, k: string) => (lqip()[k] ? `url(${lqip()[k]})` : 'none'));
    } },
  };
}

/** Build: el CSS va inline en el HTML (un pedido bloqueante menos antes del primer pintado) y las dos fuentes del
 *  hero se precargan. Las URL del CSS son relativas a assets/: se corrigen al pasarlo al HTML */
function critical(): Plugin {
  return {
    name: 'whiskey-critical',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {});
        for (const f of files.filter((f) => f.endsWith('.css'))) {
          const a = ctx.bundle![f];
          if (a.type !== 'asset') continue;
          const css = String(a.source).replaceAll('url(./', 'url(./assets/');
          html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*href="\\./${f.replace(/[.]/g, '\\.')}"[^>]*>`), () => `<style>${css}</style>`);
        }
        const fonts = files.filter((f) => /(geist-latin-wght-normal|big-shoulders-display-latin-800-normal)-.*\.woff2$/.test(f));
        const pre = fonts.map((f) => `<link rel="preload" href="./${f}" as="font" type="font/woff2" crossorigin>`).join('');
        // el 3D desde el primer milisegundo: three y el hero en paralelo con main (antes se pedían recién cuando main
        // corría), y el Worker de texturas y geometría arrancado acá mismo (mismos criterios que main.ts y bake.ts;
        // sin WebGL2 se desperdicia, es raro y no traba nada)
        const mods = files.filter((f) => /^assets\/(three|hero)-.*\.js$/.test(f)).map((f) => `<link rel="modulepreload" href="./${f}">`).join('');
        const worker = files.find((f) => /^assets\/texBake\.worker-.*\.js$/.test(f));
        // una promesa por parte (bake.ts las junta; PARTS = 3)
        const kick = worker ? `<script>(function(){if(!window.Worker||/no3d/.test(location.search)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;var l=matchMedia('(max-width: 768px), (pointer: coarse)').matches;window.__bake=[0,1,2].map(function(p){return new Promise(function(r){try{var w=new Worker('./${worker}',{type:'module'});w.onmessage=function(e){r(e.data)};w.onerror=function(){w.terminate();r(null)};w.postMessage({part:p,lite:l,texSize:l?512:1024,beams:true})}catch(e){r(null)}})})})()</script>` : '';
        return html.replace('</title>', `</title>${kick}${mods}${pre}`);
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  // npm run analyze: mapa del bundle en dist/stats.html (tamaños con gzip y Brotli)
  plugins: [seo(), critical(), mode === 'analyze' && visualizer({ filename: 'dist/stats.html', gzipSize: true, brotliSize: true })],
  // rutas relativas: el dist/ funciona servido desde la raíz, desde una subcarpeta o desde cualquier IP
  base: './',
  // túnel público (npm run tunnel): Vite bloquea hosts desconocidos; las IP de la red local ya están permitidas
  server: { allowedHosts: ['.trycloudflare.com'] },
  preview: { allowedHosts: ['.trycloudflare.com'] },
  // las texturas se generan en un Web Worker de módulo (src/scene/texBake.worker.ts)
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700, // three.js pesa ~600 KB sin comprimir y se carga diferido
    // three.js va en su propio chunk y se carga recién cuando el hero lo pide
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) } },
  },
}));
