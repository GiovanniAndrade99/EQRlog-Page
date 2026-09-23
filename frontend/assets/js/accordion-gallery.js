/* ==========================================================================
   EqrLog — Accordion Gallery (porta vanilla JS + GSAP do componente React
   AccordionGallery). Usado na secao "Na estrada" do frota.html: cada painel
   e um tipo de veiculo (VUC, Toco, Carreta...) e expande no hover, com
   parallax leve na imagem e o label surgindo com stagger.

   Guard no topo: se nao existir .accordion-gallery na pagina, ou se o GSAP
   nao tiver carregado, o script nao faz nada (sem erro no console).
   ========================================================================== */
(function () {
  var galleries = document.querySelectorAll('.accordion-gallery');
  if (!galleries.length) return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = typeof window.gsap !== 'undefined';

  galleries.forEach(function (root) {
    var panels = Array.prototype.slice.call(root.querySelectorAll('.ag-panel'));
    if (!panels.length) return;

    var vertical = root.classList.contains('accordion-gallery--vertical');
    var count = panels.length;

    // Config lida dos data-attributes do container, com os mesmos defaults
    // do componente original.
    var cfg = {
      expandRatio: parseFloat(root.dataset.expandRatio) || 0.52,
      duration: REDUCE_MOTION ? 0 : (parseFloat(root.dataset.duration) || 0.6),
      ease: root.dataset.ease || 'power3.out',
      parallax: parseFloat(root.dataset.parallax) || 0.5,
      tilt: REDUCE_MOTION ? 0 : (parseFloat(root.dataset.tilt) || 8),
      stagger: REDUCE_MOTION ? 0 : (parseFloat(root.dataset.stagger) || 0.06),
      trigger: root.dataset.trigger || 'hover',
      grayscale: root.dataset.grayscale !== 'false'
    };

    var defaultIndex = Math.min(Math.max(parseInt(root.dataset.defaultIndex, 10) || 0, 0), count - 1);
    var active = defaultIndex;
    var mediaSize = 320;
    var timeline = null;

    var media = panels.map(function (p) { return p.querySelector('.ag-panel__media'); });
    var bars = panels.map(function (p) { return p.querySelector('.ag-panel__bar'); });
    var texts = panels.map(function (p) {
      // texto + meta (ex: "Carreta" + "ate 41t") animam juntos, como um bloco so
      var t = p.querySelector('.ag-panel__text');
      var m = p.querySelector('.ag-panel__meta');
      return m ? [t, m] : [t];
    });

    function applyLayoutFallback() {
      // Sem GSAP (falha de rede no CDN, por exemplo): so alterna a classe
      // ativa e deixa o CSS transitar flex-grow via a media query padrao.
      panels.forEach(function (panel, i) {
        panel.classList.toggle('ag-panel--active', i === active);
        panel.style.flexGrow = i === active ? String(1 + (cfg.expandRatio * (count - 1)) / (1 - cfg.expandRatio)) : '1';
        panel.setAttribute('aria-current', i === active ? 'true' : 'false');
      });
    }

    function applyLayout(animate) {
      if (!hasGsap) { applyLayoutFallback(); return; }

      var r = Math.min(Math.max(cfg.expandRatio, 0.2), 0.9);
      var grow = count > 1 ? (r * (count - 1)) / (1 - r) : 1;

      if (timeline) timeline.kill();
      var dur = animate ? cfg.duration : 0;
      var tl = gsap.timeline();

      panels.forEach(function (panel, i) {
        var isActive = i === active;
        panel.classList.toggle('ag-panel--active', isActive);
        panel.setAttribute('aria-current', isActive ? 'true' : 'false');

        var rot = isActive ? 0 : (i < active ? cfg.tilt : -cfg.tilt);
        var rotProp = vertical ? { rotateX: -rot } : { rotateY: rot };

        tl.to(panel, Object.assign({ flexGrow: isActive ? grow : 1, duration: dur, ease: cfg.ease }, rotProp), 0);

        var m = media[i];
        if (m) {
          var drift = Math.max(-1.5, Math.min(1.5, active - i));
          var shift = drift * cfg.parallax * mediaSize * 0.06;
          var gray = cfg.grayscale ? (isActive ? 0 : 1) : 0;
          tl.to(m, {
            xPercent: -50,
            yPercent: -50,
            x: vertical ? 0 : (isActive ? 0 : shift),
            y: vertical ? (isActive ? 0 : shift) : 0,
            '--ag-gray': gray,
            '--ag-dim': isActive ? 0 : 0.35,
            duration: dur,
            ease: cfg.ease
          }, 0);
        }

        var bar = bars[i], textEls = texts[i];
        if (bar && textEls) {
          var targets = [bar].concat(textEls);
          if (isActive) {
            tl.to(targets, { opacity: 1, x: 0, duration: dur, ease: cfg.ease, stagger: cfg.stagger }, 0);
          } else {
            tl.to(targets, { opacity: 0, x: -14, duration: dur * 0.6, ease: cfg.ease }, 0);
          }
        }
      });

      timeline = tl;
    }

    function measure() {
      var rect = root.getBoundingClientRect();
      var total = vertical ? rect.height : rect.width;
      var gapPx = parseFloat(getComputedStyle(root).gap) || 10;
      var usable = Math.max(total - gapPx * (count - 1), 120);
      var size = Math.max(140, usable * Math.min(Math.max(cfg.expandRatio, 0.2), 0.9) * 1.22);
      mediaSize = size;
      root.style.setProperty('--ag-media-size', size + 'px');
      applyLayout(false);
    }

    function setActive(i, animate) {
      if (i === active) return;
      active = ((i % count) + count) % count;
      applyLayout(animate !== false);
    }

    panels.forEach(function (panel, i) {
      if (cfg.trigger === 'hover') {
        panel.addEventListener('mouseenter', function () { setActive(i); });
      }
      panel.addEventListener('focus', function () { setActive(i); });
      panel.addEventListener('click', function (e) {
        if (i !== active) {
          e.preventDefault();
          setActive(i);
        }
      });
      panel.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          setActive(i + 1);
          panels[active].focus();
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          setActive(i - 1);
          panels[active].focus();
        }
      });
    });

    measure();
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(measure);
      ro.observe(root);
    } else {
      window.addEventListener('resize', measure);
    }
  });
})();
