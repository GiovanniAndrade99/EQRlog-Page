/* ==========================================================================
   EqrLog — Dot Particle Canvas (porta vanilla JS do componente React
   DotParticleCanvas). Usado como fundo do hero da pagina de frota
   (frota.html): preenche o container com uma cor solida e solta uma
   explosao de particulas no clique/toque — mesmo comportamento do
   componente original, so que dimensionado pelo container em vez da
   janela inteira (aqui ele vive dentro do hero, nao a pagina toda).

   Alem do burst no clique/toque, o canvas tambem solta particulas sozinho
   (flutuando devagar, sem gravidade, com fade-in/fade-out) pra nao ficar
   um fundo parado quando ninguem interage — controlavel via data-ambient
   (liga por padrao; "false" desliga), data-ambient-interval (ms entre
   cada particula nova) e data-ambient-max (teto de particulas ambiente
   vivas ao mesmo tempo, pra nao virar poeira demais).

   Guard no topo: sem .dot-particle-canvas na pagina, nada acontece.
   ========================================================================== */
(function () {
  var containers = document.querySelectorAll('.dot-particle-canvas');
  if (!containers.length) return;

  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  containers.forEach(function (container) {
    var backgroundColor = container.dataset.bgColor || '#F5F3F0';
    var particleColor = container.dataset.particleColor || '100, 100, 100';
    var animationSpeed = parseFloat(container.dataset.animationSpeed) || 0.006;
    // "reduzir movimento" so desliga a atividade AMBIENTE (automatica,
    // continua) — um burst de clique e curto e disparado pela propria
    // pessoa, entao continua funcionando mesmo com a preferencia ativa.
    var ambientEnabled = container.dataset.ambient !== 'false' && !REDUCE_MOTION;
    var ambientInterval = parseFloat(container.dataset.ambientInterval) || 260;
    var ambientMax = parseFloat(container.dataset.ambientMax) || 70;

    var canvas = container.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      container.appendChild(canvas);
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var dpr = 1;
    var particles = [];
    var ambientCount = 0;
    var ambientTimer = 0;
    var time = 0;
    var requestId = null;

    function resizeCanvas() {
      dpr = window.devicePixelRatio || 1;
      var rect = container.getBoundingClientRect();
      var width = rect.width;
      var height = rect.height;

      // tamanho real em memoria (escalado pra tela de alta densidade)
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      // escala de volta via CSS
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      // escala o contexto pra desenhar no tamanho certo
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }

    function spawnBurst(x, y) {
      var numParticles = 25 + Math.random() * 15; // 25-40 particulas
      var i;
      for (i = 0; i < numParticles; i++) {
        var angle = (Math.PI * 2 * i) / numParticles + (Math.random() - 0.5) * 0.5;
        var speed = 2 + Math.random() * 4;
        particles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 2000 + Math.random() * 3000,
          size: 1 + Math.random() * 3,
          angle: angle,
          gravity: 0.02,
          maxAlpha: 0.8,
          fadeIn: 0
        });
      }
      // algumas particulas maiores e mais lentas, pra variar
      for (i = 0; i < 8; i++) {
        var a2 = Math.random() * Math.PI * 2;
        var s2 = 0.5 + Math.random() * 1.5;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(a2) * s2,
          vy: Math.sin(a2) * s2,
          life: 0,
          maxLife: 4000 + Math.random() * 2000,
          size: 2 + Math.random() * 2,
          angle: a2,
          gravity: 0.02,
          maxAlpha: 0.8,
          fadeIn: 0
        });
      }
    }

    function spawnAmbient() {
      if (ambientCount >= ambientMax) return;
      var width = canvas.clientWidth;
      var height = canvas.clientHeight;
      var angle = Math.random() * Math.PI * 2;
      var speed = 0.05 + Math.random() * 0.2; // flutuacao bem devagar

      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 9000 + Math.random() * 7000,
        size: 0.6 + Math.random() * 1.4,
        angle: angle,
        gravity: 0,
        maxAlpha: 0.35 + Math.random() * 0.25,
        fadeIn: 0.15,
        ambient: true
      });
      ambientCount++;
    }

    function pointFromEvent(e) {
      var rect = canvas.getBoundingClientRect();
      var point = e.touches ? e.touches[0] : e;
      return { x: point.clientX - rect.left, y: point.clientY - rect.top };
    }

    function handlePointerDown(e) {
      var p = pointFromEvent(e);
      spawnBurst(p.x, p.y);
    }

    function animate() {
      time += animationSpeed;

      var width = canvas.clientWidth;
      var height = canvas.clientHeight;

      if (ambientEnabled) {
        ambientTimer += 16;
        while (ambientTimer >= ambientInterval) {
          ambientTimer -= ambientInterval;
          spawnAmbient();
        }
      }

      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, width, height);

      particles = particles.filter(function (particle) {
        particle.life += 16; // assumindo 60fps
        particle.x += particle.vx;
        particle.y += particle.vy;

        particle.vy += particle.gravity; // 0 nas ambiente, sutil nas do clique
        particle.vx *= 0.995; // resistencia do ar
        particle.vy *= 0.995;

        // movimento organico
        particle.x += Math.sin(time + particle.angle) * 0.3;
        particle.y += Math.cos(time + particle.angle * 0.7) * 0.2;

        var lifeProgress = particle.life / particle.maxLife;
        var fadeIn = particle.fadeIn ? Math.min(lifeProgress / particle.fadeIn, 1) : 1;
        var fadeOut = Math.max(0, 1 - lifeProgress);
        var alpha = Math.max(0, Math.min(fadeIn, fadeOut) * particle.maxAlpha);
        var currentSize = particle.size * (1 - lifeProgress * 0.3);

        if (alpha > 0) {
          ctx.fillStyle = 'rgba(' + particleColor + ', ' + alpha + ')';
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, currentSize, 0, 2 * Math.PI);
          ctx.fill();
        }

        var alive = (
          particle.life < particle.maxLife &&
          particle.x > -50 && particle.x < width + 50 &&
          particle.y > -50 && particle.y < height + 50
        );
        if (!alive && particle.ambient) ambientCount--;
        return alive;
      });

      requestId = requestAnimationFrame(animate);
    }

    resizeCanvas();

    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(resizeCanvas);
      ro.observe(container);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }

    canvas.addEventListener('mousedown', handlePointerDown);
    canvas.addEventListener('touchstart', handlePointerDown, { passive: true });
    animate();
  });
})();
