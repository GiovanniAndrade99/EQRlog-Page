/* ==========================================================================
   EqrLog — Text Block Reveal (porta em GSAP puro do componente React
   "TextAnimation"/"TextReveal", sem trazer React/Next.js pro projeto — usa
   o GSAP + SplitText + ScrollTrigger ja vendorizados em assets/js/vendor/).
   Quebra o texto do elemento em linhas; cada linha ganha um bloco colorido
   que entra da esquerda, revela o texto por baixo e sai pela direita —
   efeito editorial de "wipe", em cascata entre linhas/elementos. Dispara
   quando o elemento entra na tela, via ScrollTrigger, uma vez so.

   Uso: <h1 data-text-reveal data-block-color="var(--gold)">Texto</h1>
   data-block-color: cor do bloco (padrao var(--gold))
   data-stagger: delay entre linhas, em segundos (padrao 0.22 — devagar de
     proposito, o componente original usa 0.1s, mas aqui o efeito precisa
     ficar pausado, editorial, nao correndo)
   data-duration: duracao de cada metade do wipe, em segundos (padrao 1.1,
     tambem mais lento que o padrao original de 0.85s)
   data-reveal-delay: atraso antes de comecar a varrer, em segundos (padrao 0)

   Guard no topo: sem [data-text-reveal] na pagina, ou sem gsap/SplitText/
   ScrollTrigger carregados (ex.: falha ao baixar um vendor), o texto normal
   continua visivel, parado, sem quebrar a pagina.
   ========================================================================== */
(function () {
  var targets = document.querySelectorAll('[data-text-reveal]');
  if (!targets.length) return;
  if (typeof gsap === 'undefined' || typeof SplitText === 'undefined' || typeof ScrollTrigger === 'undefined') return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (REDUCE_MOTION) return; // texto real, parado, sem split nem wipe

  gsap.registerPlugin(SplitText, ScrollTrigger);

  function setup(el) {
    var blockColor = el.dataset.blockColor || 'var(--gold)';
    var stagger = parseFloat(el.dataset.stagger);
    if (isNaN(stagger)) stagger = 0.22;
    var duration = parseFloat(el.dataset.duration);
    if (isNaN(duration)) duration = 1.1;
    var revealDelay = parseFloat(el.dataset.revealDelay) || 0;

    var split = new SplitText(el, { type: 'lines', linesClass: 'tr-line' });
    var lines = split.lines;
    var blocks = [];

    lines.forEach(function (line) {
      var wrapper = document.createElement('div');
      wrapper.className = 'tr-line-wrapper';
      line.parentNode.insertBefore(wrapper, line);
      wrapper.appendChild(line);

      var block = document.createElement('div');
      block.className = 'tr-block';
      block.style.backgroundColor = blockColor;
      wrapper.appendChild(block);
      blocks.push(block);
    });

    gsap.set(lines, { opacity: 0 });
    gsap.set(blocks, { scaleX: 0, transformOrigin: 'left center' });

    function playLine(block, line, index) {
      gsap.timeline({ delay: revealDelay + index * stagger })
        .to(block, { scaleX: 1, duration: duration, ease: 'power4.inOut' })
        .set(line, { opacity: 1 })
        .set(block, { transformOrigin: 'right center' })
        .to(block, { scaleX: 0, duration: duration, ease: 'power4.inOut' });
    }

    ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      once: true,
      onEnter: function () {
        blocks.forEach(function (block, i) { playLine(block, lines[i], i); });
      },
    });
  }

  function init() {
    targets.forEach(setup);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(init);
  } else {
    init();
  }
})();
