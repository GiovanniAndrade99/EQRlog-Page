/* ==========================================================================
   EqrLog — Scramble Text (porta vanilla JS de um efeito de "decodificacao"
   de texto, estilo terminal/matrix, sem trazer React pro projeto). O texto
   real do elemento comeca embaralhado com caracteres aleatorios e se revela
   da esquerda pra direita quando o elemento entra na tela — via
   IntersectionObserver, uma vez so. Espacos nunca sao embaralhados, pra nao
   quebrar a leitura das palavras durante a animacao.

   Uso: <h1 data-scramble-text data-duration="1000">Texto real aqui</h1>
   data-duration: ms que a decodificacao inteira leva (padrao 900).

   Guard no topo: sem [data-scramble-text] na pagina, nada acontece. Com
   prefers-reduced-motion, o texto real fica parado desde o inicio.
   ========================================================================== */
(function () {
  var targets = document.querySelectorAll('[data-scramble-text]');
  if (!targets.length) return;

  var CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?/~ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function randomChar() {
    return CHARS[Math.floor(Math.random() * CHARS.length)];
  }

  function scramble(target, progress) {
    var reveal = Math.floor(progress * target.length);
    var out = '';
    for (var i = 0; i < target.length; i++) {
      var ch = target[i];
      out += (i < reveal || ch === ' ') ? ch : randomChar();
    }
    return out;
  }

  function run(el, target, duration) {
    var started = null;
    function tick(now) {
      if (!started) started = now;
      var progress = Math.min(1, (now - started) / duration);
      el.textContent = progress >= 1 ? target : scramble(target, progress);
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  targets.forEach(function (el) {
    var target = el.textContent.trim();
    var duration = parseFloat(el.dataset.duration) || 900;

    // a acessibilidade nao pode depender do texto embaralhado a meio caminho
    el.setAttribute('aria-label', target);

    if (REDUCE_MOTION || !('IntersectionObserver' in window)) return;

    el.textContent = scramble(target, 0);

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            run(entry.target, target, duration);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    observer.observe(el);
  });
})();
