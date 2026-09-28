/* ==========================================================================
   EqrLog — Magic Bento (porta vanilla JS/CSS do componente React MagicBento
   do react-bits, sem React — usa o GSAP que a pagina ja carrega). Aplicado
   aos .fleet-card da secao "Tipos de veiculo" (frota.html), por cima do
   brilho de borda que eles ja tem (border-glow.js): isso aqui so acrescenta
   o que faltava do componente original —

   - particulas douradas que sobem no hover de cada card;
   - leve tilt 3D + magnetismo que seguem o cursor dentro do card;
   - ripple no clique;
   - um glow radial interno (--mb-glow/--mb-x/--mb-y) que acende conforme a
     distancia do cursor, tipo o "spotlight" do componente original — so
     que usando o dourado da marca em vez do roxo/preto padrao do react-bits.

   Guard no topo: sem .fleet-grid ou sem GSAP carregado, nada acontece.
   Tambem nao roda em mobile/touch nem com "reduzir movimento" ativo — os
   cards continuam com o brilho de borda normal, so sem os extras. */
(function () {
  var grid = document.querySelector('.fleet-grid');
  if (!grid || typeof gsap === 'undefined' || !('PointerEvent' in window)) return;

  var cards = grid.querySelectorAll('.fleet-card');
  if (!cards.length) return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IS_MOBILE = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
  if (REDUCE_MOTION || IS_MOBILE) return;

  var PARTICLE_COUNT = 8;
  var SPOTLIGHT_RADIUS = 260;

  cards.forEach(function (card) {
    var fill = document.createElement('span');
    fill.className = 'magic-fill';
    fill.setAttribute('aria-hidden', 'true');
    card.insertBefore(fill, card.firstChild);
  });

  cards.forEach(function (card) {
    var timeouts = [];
    var particles = [];
    var hovering = false;

    function spawnParticles() {
      var rect = card.getBoundingClientRect();
      for (var i = 0; i < PARTICLE_COUNT; i++) {
        (function (index) {
          var t = setTimeout(function () {
            if (!hovering) return;
            var p = document.createElement('span');
            p.className = 'magic-particle';
            p.style.left = Math.random() * rect.width + 'px';
            p.style.top = Math.random() * rect.height + 'px';
            card.appendChild(p);
            particles.push(p);

            gsap.fromTo(p, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(1.7)' });
            gsap.to(p, {
              x: (Math.random() - 0.5) * 50,
              y: (Math.random() - 0.5) * 50,
              rotation: Math.random() * 360,
              duration: 2 + Math.random() * 2,
              ease: 'none',
              repeat: -1,
              yoyo: true
            });
            gsap.to(p, { opacity: 0.35, duration: 1.4, ease: 'power2.inOut', repeat: -1, yoyo: true });
          }, index * 110);
          timeouts.push(t);
        })(i);
      }
    }

    function clearParticles() {
      timeouts.forEach(clearTimeout);
      timeouts = [];
      particles.forEach(function (p) {
        gsap.to(p, {
          scale: 0,
          opacity: 0,
          duration: 0.25,
          ease: 'back.in(1.7)',
          onComplete: function () { p.remove(); }
        });
      });
      particles = [];
    }

    card.addEventListener('pointerenter', function () {
      hovering = true;
      spawnParticles();
    });

    card.addEventListener('pointerleave', function () {
      hovering = false;
      clearParticles();
      gsap.to(card, { x: 0, y: 0, rotateX: 0, rotateY: 0, duration: 0.3, ease: 'power2.out' });
    });

    card.addEventListener('pointermove', function (e) {
      var rect = card.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      var cx = rect.width / 2;
      var cy = rect.height / 2;
      var rotateX = ((y - cy) / cy) * -6;
      var rotateY = ((x - cx) / cx) * 6;

      gsap.to(card, {
        rotateX: rotateX,
        rotateY: rotateY,
        x: (x - cx) * 0.04,
        y: (y - cy) * 0.04 - 4,
        duration: 0.15,
        ease: 'power2.out',
        transformPerspective: 900
      });
    });

    card.addEventListener('click', function (e) {
      var rect = card.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      var maxDistance = Math.max(
        Math.hypot(x, y),
        Math.hypot(x - rect.width, y),
        Math.hypot(x, y - rect.height),
        Math.hypot(x - rect.width, y - rect.height)
      );

      var ripple = document.createElement('span');
      ripple.className = 'magic-ripple';
      ripple.style.width = ripple.style.height = maxDistance * 2 + 'px';
      ripple.style.left = x - maxDistance + 'px';
      ripple.style.top = y - maxDistance + 'px';
      card.appendChild(ripple);

      gsap.fromTo(
        ripple,
        { scale: 0, opacity: 1 },
        { scale: 1, opacity: 0, duration: 0.7, ease: 'power2.out', onComplete: function () { ripple.remove(); } }
      );
    });
  });

  var spotlight = document.createElement('div');
  spotlight.className = 'magic-spotlight';
  spotlight.setAttribute('aria-hidden', 'true');
  document.body.appendChild(spotlight);

  document.addEventListener('pointermove', function (e) {
    var rect = grid.getBoundingClientRect();
    var inside = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;

    if (!inside) {
      gsap.to(spotlight, { opacity: 0, duration: 0.3, ease: 'power2.out' });
      cards.forEach(function (c) { c.style.setProperty('--mb-glow', 0); });
      return;
    }

    gsap.set(spotlight, { left: e.clientX, top: e.clientY });

    var minDistance = Infinity;
    cards.forEach(function (card) {
      var r = card.getBoundingClientRect();
      var centerX = r.left + r.width / 2;
      var centerY = r.top + r.height / 2;
      var distance = Math.max(0, Math.hypot(e.clientX - centerX, e.clientY - centerY) - Math.max(r.width, r.height) / 2);
      minDistance = Math.min(minDistance, distance);

      var proximity = SPOTLIGHT_RADIUS * 0.5;
      var glow = distance <= proximity ? 1 : distance <= SPOTLIGHT_RADIUS ? (SPOTLIGHT_RADIUS - distance) / (SPOTLIGHT_RADIUS - proximity) : 0;
      card.style.setProperty('--mb-glow', Math.max(0, Math.min(1, glow)));
      card.style.setProperty('--mb-x', e.clientX - r.left + 'px');
      card.style.setProperty('--mb-y', e.clientY - r.top + 'px');
    });

    var proximity = SPOTLIGHT_RADIUS * 0.5;
    var targetOpacity =
      minDistance <= proximity ? 0.5 : minDistance <= SPOTLIGHT_RADIUS ? ((SPOTLIGHT_RADIUS - minDistance) / (SPOTLIGHT_RADIUS - proximity)) * 0.5 : 0;
    gsap.to(spotlight, { opacity: targetOpacity, duration: targetOpacity > 0 ? 0.2 : 0.5, ease: 'power2.out' });
  });

  document.addEventListener('pointerout', function (e) {
    if (e.relatedTarget) return;
    gsap.to(spotlight, { opacity: 0, duration: 0.3, ease: 'power2.out' });
    cards.forEach(function (c) { c.style.setProperty('--mb-glow', 0); });
  });
})();
