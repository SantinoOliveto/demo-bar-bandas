// Sombreado barato del nivel bajo (Galaxy A32 y teléfonos de ese nivel). Mismo escenario, mismas luces y mismas
// texturas; cambia cómo se ilumina cada píxel. En una Mali-G52 el cuello es el fill rate: el PBR (GGX, environment
// map con PMREM, clearcoat, sheen) por píxel con 8 luces era lo más caro del frame. Acá:
// - Cada material PBR pasa a Phong (metal, laca o superficie lisa: conserva el brillo de los PAR) o a Lambert (mate),
//   con el mismo color, mapas, emisivo y normal map. El environment map no se genera: su aporte va como luz ambiente.
// - La viñeta, los degradados de arriba y de abajo y el grano eran capas CSS a pantalla completa encima del canvas
//   (el compositor las mezcla en cada frame a la resolución nativa del teléfono). Van al final del mismo shader, con
//   el mismo dibujo que .stage::after y .grain de main.css: ningún pase extra.
import * as THREE from 'three';

/** uniforms compartidos por todos los materiales baratos (hero.ts los actualiza al redimensionar) */
export const finish = { uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uNav: { value: 68 } };

// en sRGB (después de tone mapping y espacio de color), igual que el navegador compone las capas
const FINISH = /* glsl */`
{
  vec2 px = gl_FragCoord.xy / uDpr; vec2 sz = uRes / uDpr; float top = sz.y - px.y;
  vec3 ink = vec3(7.0, 5.0, 4.0) / 255.0, c = gl_FragColor.rgb;
  // radial-gradient(150% 120% at 50% 45%, transparent 60%, rgba(0,0,0,.45) 100%)
  vec2 e = (vec2(px.x, top) - sz * vec2(0.5, 0.45)) / (sz * vec2(1.5, 1.2));
  c *= 1.0 - 0.45 * clamp((length(e) - 0.6) / 0.4, 0.0, 1.0);
  // abajo: .7 → .42 (30 px) → .16 (62 px) → 0 (96 px)
  float b = px.y < 30.0 ? mix(0.7, 0.42, px.y / 30.0) : px.y < 62.0 ? mix(0.42, 0.16, (px.y - 30.0) / 32.0) : mix(0.16, 0.0, clamp((px.y - 62.0) / 34.0, 0.0, 1.0));
  c = mix(c, ink, b);
  // arriba, para que el header se lea: .55 → 0 en el alto del header + 60 px
  c = mix(c, ink, 0.55 * (1.0 - clamp(top / (uNav + 60.0), 0.0, 1.0)));
  // grano fijo al 2,2 %
  gl_FragColor.rgb = mix(c, vec3(fract(sin(dot(floor(px), vec2(12.9898, 78.233))) * 43758.5453)), 0.022);
}`;
const onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => {
  Object.assign(s.uniforms, finish);
  s.fragmentShader = `uniform vec2 uRes; uniform float uDpr; uniform float uNav;\n${s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${FINISH}`)}`;
};

/** Aporte del environment map (RoomEnvironment al 0,12) como luz ambiente. shortcut: estimado, no medido contra el
 *  PBR en un teléfono; si el nivel bajo se ve más oscuro o más lavado que el alto, se ajusta acá */
const ENV_AMBIENT = 0.18;

/** Pasa los materiales PBR de la escena a Phong/Lambert. Se llama una vez, antes de compilar (hero.ts) */
export function cheapen(scene: THREE.Scene) {
  const made = new Map<THREE.Material, THREE.Material>();
  const conv = (m: THREE.Material) => {
    const s = m as THREE.MeshPhysicalMaterial;
    if (!s.isMeshStandardMaterial) return m;
    let c = made.get(m);
    if (c) return c;
    const metal = s.metalness, coat = s.clearcoat ?? 0, rough = coat > 0 ? s.clearcoatRoughness : s.roughness;
    const p = {
      name: s.name, map: s.map, alphaMap: s.alphaMap, normalMap: s.normalMap, normalScale: s.normalScale,
      emissive: s.emissive, emissiveMap: s.emissiveMap, emissiveIntensity: s.emissiveIntensity,
      transparent: s.transparent, opacity: s.opacity, alphaTest: s.alphaTest, side: s.side, vertexColors: s.vertexColors,
      fog: s.fog, flatShading: s.flatShading, depthWrite: s.depthWrite, blending: s.blending,
      polygonOffset: s.polygonOffset, polygonOffsetFactor: s.polygonOffsetFactor, polygonOffsetUnits: s.polygonOffsetUnits,
      // en PBR un metal no tiene difuso: su color sale del brillo; queda una parte para el reflejo del ambiente
      color: s.color.clone().multiplyScalar(1 - metal * 0.85),
    };
    if (metal > 0.3 || coat > 0 || rough < 0.5) {
      c = new THREE.MeshPhongMaterial({
        ...p,
        specular: new THREE.Color(0.04, 0.04, 0.04).lerp(s.color, metal),
        shininess: Math.min(300, Math.max(4, 2 / Math.max(rough ** 4, 1e-4) - 2)), // mismo lóbulo que esa rugosidad
      });
    } else c = new THREE.MeshLambertMaterial(p);
    c.onBeforeCompile = onBeforeCompile;
    c.customProgramCacheKey = () => 'whiskey-cheap';
    made.set(m, c);
    return c;
  };
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(conv) : conv(mesh.material);
  });
  scene.add(new THREE.AmbientLight(0xffffff, ENV_AMBIENT));
}
