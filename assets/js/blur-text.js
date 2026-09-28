/* ==========================================================================
   EqrLog — Blur Text (porta vanilla JS/CSS do componente React "BlurText"
   do react-bits, sem trazer React/Framer Motion pro projeto). Quebra o
   texto do elemento em palavras, cada uma comeca borrada/deslocada/
   transparente, e revela em cascata (delay crescente por palavra) quando o
   elemento entra na tela — via IntersectionObserver, uma vez so.

   Uso: <h1 data-blur-text data-direction="top" data-delay="200">texto</h1>
   data-direction: "top" (vem de cima, padrao) ou "bottom" (vem de baixo).
   data-delay: ms entre o inicio de cada palavra (padrao 200).

   Guard no topo: sem [data-blur-text] na pagina, nada acontece.
   ========================================================================== */
(function () {
  var targets = document.querySelectorAll('[data-blur-text]');
  if (!targets.length) return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  targets.forEach(function (el) {
    var direction = el.dataset.direction === 'bottom' ? 'bottom' : 'top';
    var delay = parseFloat(el.dataset.delay) || 200;
    var words = el.textContent.trim().split(/\s+/);

    el.textContent = '';
    el.classList.add('blur-text', 'blur-text-' + direction);

    words.forEach(function (word, i) {
      var span = document.createElement('span');
      span.className = 'blur-text-word';
      span.style.setProperty('--i', i);
      span.style.transitionDelay = REDUCE_MOTION ? '0ms' : (i * delay) + 'ms';
      span.textContent = word + (i < words.length - 1 ? ' ' : '');
      el.appendChild(span);
    });

    el.classList.add('blur-text-ready');

    if (REDUCE_MOTION) {
      el.classList.add('in-view');
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
  });
})();
