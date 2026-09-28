// FROTA — brilho especular na borda dos .fleet-card (secao "Tipos de
// veiculo"), porta vanilla JS/CSS do componente React "SpecularButton" do
// react-bits (sem React). Um shader WebGL desenha um traco de luz fino que
// percorre a borda arredondada do card, sempre virado pra direcao do
// cursor na pagina (e apontando pra diagonal quando o mouse esta em cima);
// so acende quando o cursor esta por perto (uProximity), senao fica
// invisivel varrendo devagar sozinho.
//
// Cada card ganha seu proprio canvas/contexto WebGL, por cima do brilho de
// borda existente (border-glow.js) e do glow interno (magic-bento.js) —
// as tres camadas sao independentes, sem conflito de z-index.
//
// OGL vem via CDN em ESM; se o navegador nao suportar WebGL2 ou o import
// falhar, o card so fica sem o traco de luz extra (sem quebrar nada).
import { Renderer, Program, Mesh, Triangle, Color } from 'https://cdn.jsdelivr.net/npm/ogl@1.0.11/+esm';

const PAD = 20;

const VERT = `#version 300 es
in vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const FRAG = `#version 300 es
precision highp float;

uniform vec2 uCenter;
uniform vec2 uHalfSize;
uniform float uRadius;
uniform float uAngle;
uniform float uPx;
uniform vec3 uLineColor;
uniform vec3 uBaseColor;
uniform float uIntensity;
uniform float uShineSize;
uniform float uShineFade;
uniform float uThickness;
uniform float uBaseWidth;

out vec4 fragColor;

float sdRoundedRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float shapeSDF(vec2 p) { return sdRoundedRect(p, uHalfSize, uRadius); }

float gaussianLine(float d, float sigma) {
  float x = d / (sigma + 1e-6);
  float k = mix(1.0, 1.6, smoothstep(0.0, 1.5, x));
  return exp(-k * x * x);
}

void main() {
  vec2 p = gl_FragCoord.xy - uCenter;
  float d = shapeSDF(p);
  vec2 L = vec2(cos(uAngle), sin(uAngle));

  float base = (1.0 - smoothstep(0.0, uBaseWidth, abs(d))) * 0.45;

  vec2 nEll = normalize(p / (uHalfSize * uHalfSize) + 1e-6);
  float phi = acos(clamp(abs(dot(nEll, L)), 0.0, 1.0));
  float rim = 1.0 - smoothstep(uShineSize - uShineFade, uShineSize + uShineFade + 1e-4, phi);
  float line = gaussianLine(d, uThickness);
  float edgeClamp = 1.0 - smoothstep(0.5 * uPx, 3.0 * uPx, abs(d));
  float hi = line * rim * edgeClamp * uIntensity;

  vec3 col = uBaseColor * base + uLineColor * hi;
  float a = clamp(base + hi, 0.0, 1.0);
  fragColor = vec4(col, a);
}
`;

function setupSpecular(card, opts) {
  const fx = document.createElement('span');
  fx.className = 'specular-fx';
  fx.setAttribute('aria-hidden', 'true');
  card.appendChild(fx);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let renderer;
  let gl;
  try {
    renderer = new Renderer({ alpha: true, premultipliedAlpha: true, antialias: true, dpr });
    gl = renderer.gl;
  } catch (e) {
    return; // WebGL indisponivel — o card fica so com os efeitos de CSS
  }
  if (!gl) return;

  gl.clearColor(0, 0, 0, 0);

  const geometry = new Triangle(gl);
  if (geometry.attributes.uv) delete geometry.attributes.uv;

  const uniforms = {
    uCenter: { value: [0, 0] },
    uHalfSize: { value: [1, 1] },
    uRadius: { value: 0 },
    uAngle: { value: 2.4 },
    uPx: { value: dpr },
    uLineColor: { value: [1, 1, 1] },
    uBaseColor: { value: [0.32, 0.32, 0.32] },
    uIntensity: { value: 1 },
    uShineSize: { value: 0.17 },
    uShineFade: { value: 0.7 },
    uThickness: { value: 1 },
    uBaseWidth: { value: dpr }
  };

  const program = new Program(gl, { vertex: VERT, fragment: FRAG, uniforms, transparent: true, depthTest: false });
  const mesh = new Mesh(gl, { geometry, program });
  fx.appendChild(gl.canvas);

  const size = { w: 1, h: 1 };
  const resize = () => {
    const rect = card.getBoundingClientRect();
    size.w = rect.width;
    size.h = rect.height;
    renderer.setSize(rect.width + PAD * 2, rect.height + PAD * 2);
    uniforms.uCenter.value = [(PAD + rect.width / 2) * dpr, (PAD + rect.height / 2) * dpr];
    uniforms.uHalfSize.value = [(rect.width / 2) * dpr, (rect.height / 2) * dpr];
  };
  const ro = new ResizeObserver(resize);
  ro.observe(card);
  resize();

  let pointerAngle = null;
  let proximityT = 0;
  const onPointerMove = e => {
    const rect = card.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(rect.left - e.clientX, 0, e.clientX - rect.right);
    const dy = Math.max(rect.top - e.clientY, 0, e.clientY - rect.bottom);
    const dist = Math.hypot(dx, dy);
    if (dist === 0) {
      const nx = (e.clientX - cx) / (rect.width / 2);
      const ny = (cy - e.clientY) / (rect.height / 2);
      pointerAngle = Math.atan2(2 / rect.height, -2 / rect.width) + nx * 0.3 + ny * 0.15;
    } else {
      pointerAngle = Math.atan2(cy - e.clientY, e.clientX - cx);
    }
    const t = Math.max(0, 1 - dist / Math.max(opts.proximity, 1));
    proximityT = t * t * (3 - 2 * t);
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  let angle = 2.4;
  let idleAngle = 2.4;
  let bright = 0;
  let last = performance.now();
  const lineC = new Color(opts.lineColor);
  const baseC = new Color(opts.baseColor);

  const update = now => {
    requestAnimationFrame(update);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    idleAngle += opts.speed * dt;
    const steer = pointerAngle != null;
    const target = steer ? pointerAngle : idleAngle;
    const diff = ((target - angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    angle += diff * (1 - Math.exp(-dt * 7));

    bright += (proximityT - bright) * (1 - Math.exp(-dt * 8));

    uniforms.uAngle.value = angle;
    uniforms.uRadius.value = Math.min(opts.radius, Math.min(size.w, size.h) / 2) * dpr;
    uniforms.uLineColor.value = [lineC.r, lineC.g, lineC.b];
    uniforms.uBaseColor.value = [baseC.r, baseC.g, baseC.b];
    uniforms.uIntensity.value = opts.intensity * bright;
    uniforms.uShineSize.value = (opts.shineSize * Math.PI) / 180;
    uniforms.uShineFade.value = (opts.shineFade * Math.PI) / 180;
    uniforms.uThickness.value = opts.thickness * dpr;
    renderer.render({ scene: mesh });
  };
  requestAnimationFrame(update);
}

function init() {
  const cards = document.querySelectorAll('.fleet-grid .fleet-card');
  if (!cards.length) return;

  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isMobile = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
  if (reduced || isMobile) return;

  const opts = {
    radius: 14,
    lineColor: '#f0e2c0',
    baseColor: '#c3a15b',
    intensity: 1,
    shineSize: 12,
    shineFade: 42,
    thickness: 1.4,
    speed: 0.3,
    proximity: 200
  };

  cards.forEach(card => setupSpecular(card, opts));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
