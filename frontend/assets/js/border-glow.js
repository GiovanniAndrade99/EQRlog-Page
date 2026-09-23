/* ==========================================================================
   EqrLog — Border Glow (porta vanilla JS do componente React BorderGlow).
   Aplicado aos .fleet-card da secao "Tipos de veiculo" do frota.html: um
   anel de gradiente colorido + halo externo que acompanham o cursor perto
   das bordas do card (CSS cuida do visual, ver assets/css/border-glow.css).

   Guard no topo: sem .border-glow-card na pagina, o script nao faz nada.
   Sem suporte a pointer events tambem nao faz nada (o card so fica sem o
   efeito extra, mantendo a aparencia normal de sempre).
   ========================================================================== */
(function () {
  var cards = document.querySelectorAll('.border-glow-card');
  if (!cards.length || !('PointerEvent' in window)) return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function parseHSL(str) {
    var m = String(str).match(/([\d.]+)\s*([\d.]+)%?\s*([\d.]+)%?/);
    if (!m) return { h: 40, s: 80, l: 80 };
    return { h: parseFloat(m[1]), s: parseFloat(m[2]), l: parseFloat(m[3]) };
  }

  function applyGlowVars(el, glowColor, intensity) {
    var c = parseHSL(glowColor);
    var base = c.h + 'deg ' + c.s + '% ' + c.l + '%';
    var opacities = [100, 60, 50, 40, 30, 20, 10];
    var keys = ['', '-60', '-50', '-40', '-30', '-20', '-10'];
    for (var i = 0; i < opacities.length; i++) {
      el.style.setProperty('--glow-color' + keys[i], 'hsl(' + base + ' / ' + Math.min(opacities[i] * intensity, 100) + '%)');
    }
  }

  var GRADIENT_POSITIONS = ['80% 55%', '69% 34%', '8% 6%', '41% 38%', '86% 85%', '82% 18%', '51% 4%'];
  var GRADIENT_KEYS = ['--gradient-one', '--gradient-two', '--gradient-three', '--gradient-four', '--gradient-five', '--gradient-six', '--gradient-seven'];
  var COLOR_MAP = [0, 1, 2, 0, 1, 2, 1];

  function applyGradientVars(el, colors) {
    for (var i = 0; i < GRADIENT_KEYS.length; i++) {
      var color = colors[Math.min(COLOR_MAP[i], colors.length - 1)];
      el.style.setProperty(GRADIENT_KEYS[i], 'radial-gradient(at ' + GRADIENT_POSITIONS[i] + ', ' + color + ' 0px, transparent 50%)');
    }
    el.style.setProperty('--gradient-base', 'linear-gradient(' + colors[0] + ' 0 100%)');
  }

  function getCenter(el) {
    var r = el.getBoundingClientRect();
    return [r.width / 2, r.height / 2];
  }

  function edgeProximity(el, x, y) {
    var c = getCenter(el), cx = c[0], cy = c[1];
    var dx = x - cx, dy = y - cy;
    var kx = Infinity, ky = Infinity;
    if (dx !== 0) kx = cx / Math.abs(dx);
    if (dy !== 0) ky = cy / Math.abs(dy);
    return Math.min(Math.max(1 / Math.min(kx, ky), 0), 1);
  }

  function cursorAngle(el, x, y) {
    var c = getCenter(el), cx = c[0], cy = c[1];
    var dx = x - cx, dy = y - cy;
    if (dx === 0 && dy === 0) return 0;
    var deg = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
    if (deg < 0) deg += 360;
    return deg;
  }

  cards.forEach(function (card) {
    var edgeSensitivity = parseFloat(card.dataset.edgeSensitivity) || 30;
    var glowColor = card.dataset.glowColor || '40 80 80';
    var glowIntensity = parseFloat(card.dataset.glowIntensity) || 1;
    var coneSpread = parseFloat(card.dataset.coneSpread) || 25;
    var glowPadding = parseFloat(card.dataset.glowRadius) || 24;
    var fillOpacity = card.dataset.fillOpacity !== undefined ? parseFloat(card.dataset.fillOpacity) : 0.5;
    var cardBg = card.dataset.cardBg || '#f8f6f1';
    var colors = (card.dataset.colors || '#c3a15b,#17304a,#e7d6ad').split(',').map(function (s) { return s.trim(); });

    card.style.setProperty('--edge-sensitivity', edgeSensitivity);
    card.style.setProperty('--cone-spread', coneSpread);
    card.style.setProperty('--glow-padding', glowPadding + 'px');
    card.style.setProperty('--fill-opacity', fillOpacity);
    card.style.setProperty('--card-bg', cardBg);
    if (card.dataset.borderRadius) card.style.setProperty('--border-radius', card.dataset.borderRadius + 'px');

    applyGlowVars(card, glowColor, glowIntensity);
    applyGradientVars(card, colors);

    // injeta o halo externo (.edge-light) e agrupa o conteudo original do
    // card num wrapper (.border-glow-inner) que fica sempre por cima das
    // camadas de brilho — feito uma vez so, direto no DOM.
    if (!card.querySelector(':scope > .edge-light')) {
      var edge = document.createElement('span');
      edge.className = 'edge-light';
      edge.setAttribute('aria-hidden', 'true');
      card.insertBefore(edge, card.firstChild);

      var inner = document.createElement('div');
      inner.className = 'border-glow-inner';
      var node = edge.nextSibling;
      while (node) {
        var next = node.nextSibling;
        inner.appendChild(node);
        node = next;
      }
      card.appendChild(inner);
    }

    if (REDUCE_MOTION) return; // mantem o anel/halo, so nao segue o cursor

    card.addEventListener('pointermove', function (e) {
      var rect = card.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      card.style.setProperty('--edge-proximity', (edgeProximity(card, x, y) * 100).toFixed(3));
      card.style.setProperty('--cursor-angle', cursorAngle(card, x, y).toFixed(3) + 'deg');
    });
  });
})();
