/* ==========================================================================
   EqrLog — comportamento compartilhado pelas paginas do site
   (eqrlog-landing.html, contato.html, carreiras.html, glossario.html). Todo bloco abaixo
   faz "guard" checando se os elementos existem antes de agir — assim o
   mesmo arquivo funciona em qualquer uma das paginas sem erro no console,
   mesmo que a pagina nao tenha aquele elemento especifico.
   ========================================================================== */
(function(){
  var REDUCE_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE_POINTER = window.matchMedia && window.matchMedia('(hover:hover) and (pointer:fine)').matches;
  var CONTACT_EMAIL = 'giovanniaa052@gmail.com';

  // --------------------------------------------------------------------
  // Dropdown do menu (Carreiras / Glossario / Fale conosco) no header:
  // o hover ja funciona so com CSS, isso aqui garante clique/toque em
  // telas sem mouse — e fecha ao clicar fora ou apertar Escape.
  // --------------------------------------------------------------------
  document.querySelectorAll('.nav-dropdown').forEach(function(dd){
    var trigger = dd.querySelector('.nav-dropdown-trigger');
    if(!trigger) return;
    trigger.addEventListener('click', function(event){
      event.stopPropagation();
      dd.classList.toggle('open');
    });
  });
  document.addEventListener('click', function(){
    document.querySelectorAll('.nav-dropdown.open').forEach(function(dd){ dd.classList.remove('open'); });
  });
  document.addEventListener('keydown', function(event){
    if(event.key === 'Escape'){
      document.querySelectorAll('.nav-dropdown.open').forEach(function(dd){ dd.classList.remove('open'); });
    }
  });

  // --------------------------------------------------------------------
  // Menu mobile (hamburguer): abre/fecha o .nav-links como painel em vez
  // dele simplesmente sumir em telas pequenas. Fecha ao clicar num link,
  // ao apertar Escape ou ao redimensionar de volta pro desktop.
  // --------------------------------------------------------------------
  var navToggle = document.querySelector('.nav-toggle');
  var navLinksPanel = document.querySelector('.nav-links');
  if(navToggle && navLinksPanel){
    var closeNavPanel = function(){
      navToggle.classList.remove('open');
      navToggle.setAttribute('aria-expanded', 'false');
      navLinksPanel.classList.remove('open');
    };
    navToggle.addEventListener('click', function(){
      var isOpen = navToggle.classList.toggle('open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
      navLinksPanel.classList.toggle('open', isOpen);
    });
    navLinksPanel.querySelectorAll('a').forEach(function(link){
      link.addEventListener('click', closeNavPanel);
    });
    document.addEventListener('keydown', function(event){
      if(event.key === 'Escape') closeNavPanel();
    });
    window.addEventListener('resize', function(){
      if(window.innerWidth > 860) closeNavPanel();
    });
  }

  // --------------------------------------------------------------------
  // Efeito "decrypt" (text scramble) no headline do hero — so existe na home
  // --------------------------------------------------------------------
  var SCRAMBLE_CHARS = '!<>-_\\/[]{}=+*^?#0101';
  // update() monta HTML (precisa do <span class="dchar">), entao todo
  // caractere de texto passa por aqui — senao um "<" sorteado vira inicio
  // de tag e quebra o titulo no meio da animacao.
  function escapeChar(ch){
    return ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '&' ? '&amp;' : ch;
  }

  function TextScramble(el){
    this.el = el;
    this.frame = 0;
    this.frameRequest = null;
    this.queue = [];
    this.resolve = null;
  }
  TextScramble.prototype.setText = function(newText){
    var oldText = this.el.textContent;
    var length = Math.max(oldText.length, newText.length);
    var self = this;
    var promise = new Promise(function(res){ self.resolve = res; });
    this.queue = [];
    for(var i = 0; i < length; i++){
      var from = oldText[i] || '';
      var to = newText[i] || '';
      var start = Math.floor(Math.random() * 18);
      var end = start + Math.floor(Math.random() * 18) + 8;
      this.queue.push({ from: from, to: to, start: start, end: end, char: null });
    }
    cancelAnimationFrame(this.frameRequest);
    this.frame = 0;
    this.update();
    return promise;
  };
  TextScramble.prototype.update = function(){
    var output = '';
    var complete = 0;
    for(var i = 0; i < this.queue.length; i++){
      var item = this.queue[i];
      if(this.frame >= item.end){
        complete++;
        output += escapeChar(item.to);
      } else if(this.frame >= item.start){
        if(!item.char || Math.random() < 0.3){
          item.char = SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        }
        output += '<span class="dchar">' + escapeChar(item.char) + '</span>';
      } else {
        output += escapeChar(item.from);
      }
    }
    this.el.innerHTML = output;
    if(complete === this.queue.length){
      this.resolve();
    } else {
      this.frameRequest = requestAnimationFrame(this.update.bind(this));
      this.frame++;
    }
  };

  (function runDecrypt(){
    var ids = ['dtxt1', 'dtxt2', 'dtxt3'];
    var anyFound = ids.some(function(id){ return !!document.getElementById(id); });
    if(!anyFound || REDUCE_MOTION) return;
    ids.forEach(function(id, idx){
      var el = document.getElementById(id);
      if(!el) return;
      var finalText = el.textContent;
      el.textContent = '';
      var fx = new TextScramble(el);
      setTimeout(function(){ fx.setText(finalText); }, idx * 260);
    });
  })();

  // --------------------------------------------------------------------
  // Scroll reveal em SEQUENCIA via IntersectionObserver (.reveal) —
  // bidirecional: entra na tela = aparece, sai (pra cima OU pra baixo) = some
  // de novo e reaparece quando o usuario rolar ate ali outra vez.
  //
  // Dentro de cada secao, primeiro entra a ESCRITA (eyebrow, titulo,
  // subtitulo, paragrafos), uma depois da outra; so depois entram os
  // CARDS/BLOCOS, tambem um a um. O JS so classifica e numera os filhos
  // (.seq-text / .seq-card + --seq-i / --seq-j); visual e tempos ficam no CSS
  // (variaveis --seq-* em :root).
  // --------------------------------------------------------------------
  var SEQ_TEXT = '.eyebrow, h1, h2, h3, h4, p, ul, ol, .stage-badge, .notfound-code, .feature-text, .glossary-term, .section-sub, .lead';
  // ja tem efeito proprio de texto (blur-text, scramble, wipe): conta na
  // ordem, mas nao recebe a animacao daqui
  var SEQ_OWN_EFFECT = '[data-blur-text], [data-scramble-text], [data-text-reveal]';
  // containers cujos filhos sao os cards (cada filho entra separado)
  var SEQ_GROUPS = '.reveal-stagger, .grid2, .grid3, .steps-grid, .gallery-grid, .values-list, .fleet-grid, .path-grid, .partners-grid, .investor-thesis, .problem-list';
  // envoltorios sem visual proprio: desce neles em vez de animar o bloco todo
  var SEQ_WRAPPERS = '.about-grid, .about-copy, .glossary-hero-copy';

  function seqCollect(root, text, cards){
    Array.prototype.forEach.call(root.children, function(el){
      if(el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
      if(el.classList.contains('reveal')) return; // secao aninhada: tem a propria sequencia
      if(el.matches(SEQ_TEXT)){ text.push(el); return; }
      if(el.matches(SEQ_GROUPS)){
        Array.prototype.forEach.call(el.children, function(c){ if(!c.classList.contains('reveal')) cards.push(c); });
        return;
      }
      if((el.tagName === 'DIV' && !el.className) || el.matches(SEQ_WRAPPERS) || el.querySelector('.reveal')){
        seqCollect(el, text, cards);
        return;
      }
      cards.push(el);
    });
  }

  // Devolve a lista de itens animados da secao (ou null se nao achou nada).
  function seqSetup(root){
    var text = [], cards = [], items = [];
    seqCollect(root, text, cards);
    if(!text.length && !cards.length) return null;

    text.forEach(function(el, i){
      if(el.matches(SEQ_OWN_EFFECT)) return;
      el.classList.add('seq-item', 'seq-text');
      el.style.setProperty('--seq-i', Math.min(i, 5));
      items.push(el);
    });
    cards.forEach(function(el, j){
      el.classList.add('seq-item', 'seq-card');
      if(el.classList.contains('step-card')) el.classList.add('seq-blur');
      // ja tem animation propria (ex.: mapa flutuante): so o fade, sem sobrescreve-la
      if(getComputedStyle(el).animationName !== 'none') el.classList.add('seq-keepanim');
      el.style.setProperty('--seq-j', Math.min(j, 6));
      items.push(el);
    });
    root.style.setProperty('--seq-tn', Math.min(text.length, 4));
    root.style.setProperty('--seq-has-text', text.length ? 1 : 0);
    root.classList.add('seq-ready');
    return items;
  }

  var revealEls = document.querySelectorAll('.reveal');
  if(revealEls.length){
    if('IntersectionObserver' in window){
      if(!REDUCE_MOTION){
        revealEls.forEach(function(el){ el._seqItems = seqSetup(el); });
      }
      var obs = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          var on = entry.isIntersecting;
          entry.target.classList.toggle('in-view', on);
          if(entry.target._seqItems){
            entry.target._seqItems.forEach(function(el){ el.classList.toggle('seq-in', on); });
          }
        });
      }, { threshold: 0.15 });
      revealEls.forEach(function(el){ obs.observe(el); });
    } else {
      revealEls.forEach(function(el){ el.classList.add('in-view'); });
    }
  }

  // --------------------------------------------------------------------
  // Contadores animados ([data-count])
  // --------------------------------------------------------------------
  var counters = document.querySelectorAll('[data-count]');
  if(counters.length){
    var animated = new WeakSet();
    var animateCount = function(el){
      if(animated.has(el)) return;
      animated.add(el);
      var target = parseFloat(el.getAttribute('data-count'));
      var duration = 1300;
      var start = null;
      function step(ts){
        if(!start) start = ts;
        var progress = Math.min((ts - start) / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.floor(eased * target);
        if(progress < 1) requestAnimationFrame(step);
        else el.textContent = target;
      }
      requestAnimationFrame(step);
    };
    if('IntersectionObserver' in window){
      var counterObs = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if(entry.isIntersecting){
            animateCount(entry.target);
            counterObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.4 });
      counters.forEach(function(el){ counterObs.observe(el); });
    } else {
      counters.forEach(animateCount);
    }
  }

  // --------------------------------------------------------------------
  // Hub de contato/carreiras: abas + pre-selecao via hash da URL
  // (ex: contato.html#painel-duvidas abre direto na aba de duvidas)
  // --------------------------------------------------------------------
  var contactTabs = document.querySelectorAll('.contact-tab');
  var contactPanels = document.querySelectorAll('.contact-panel');

  function activateContactPanel(panelId){
    if(!panelId) return;
    var exists = Array.prototype.some.call(contactPanels, function(p){ return p.id === panelId; });
    if(!exists) return;
    contactTabs.forEach(function(t){ t.classList.toggle('active', t.getAttribute('data-panel') === panelId); });
    contactPanels.forEach(function(p){ p.classList.toggle('active', p.id === panelId); });
  }

  contactTabs.forEach(function(tab){
    tab.addEventListener('click', function(){
      activateContactPanel(tab.getAttribute('data-panel'));
      history.replaceState(null, '', '#' + tab.getAttribute('data-panel'));
    });
  });

  if(window.location.hash) activateContactPanel(window.location.hash.slice(1));
  // Cobre cliques em links "#painel-x" apontando pra um painel já na mesma pagina
  // (o navegador so muda a URL, nao dispara nenhum evento de carregamento).
  window.addEventListener('hashchange', function(){ activateContactPanel(window.location.hash.slice(1)); });

  // --------------------------------------------------------------------
  // Envio dos formularios via mailto (sem backend): monta assunto/corpo
  // a partir dos campos preenchidos, usando o texto do <label> de cada um.
  // --------------------------------------------------------------------
  function buildMailBody(form){
    var lines = [];
    // input[type=checkbox] (ex: consentimento da Política de Privacidade) é so
    // uma confirmacao pra habilitar o envio, nao um dado do candidato/contato —
    // por isso fica fora do corpo do e-mail.
    form.querySelectorAll('input[name]:not([type="checkbox"]), select[name], textarea[name]').forEach(function(field){
      var label = form.querySelector('label[for="' + field.id + '"]');
      var text = (label ? label.textContent : field.name).trim();
      // input[type=file] nao expõe o caminho real (o navegador retorna "C:\fakepath\...");
      // usamos so o nome do arquivo escolhido, so pra lembrar o candidato de anexa-lo.
      var value = field.type === 'file'
        ? (field.files && field.files[0] ? field.files[0].name + ' (anexar manualmente)' : '')
        : field.value.trim();
      if(value) lines.push(text + ': ' + value);
    });
    return lines.join('\n');
  }

  // Curriculo: o atributo accept so filtra o seletor do sistema (da pra
  // trocar pra "Todos os arquivos"), entao a extensao e o tamanho sao
  // conferidos de novo aqui. setCustomValidity faz o checkValidity() do
  // submit abaixo barrar o envio com a mensagem nativa do navegador.
  var CV_MAX_BYTES = 5 * 1024 * 1024;
  var CV_EXTENSIONS = /\.(pdf|docx?)$/i;
  document.querySelectorAll('input[type="file"][name="cv"]').forEach(function(input){
    input.addEventListener('change', function(){
      var file = input.files && input.files[0];
      var message = '';
      if(file && !CV_EXTENSIONS.test(file.name)) message = 'Envie o currículo em PDF, DOC ou DOCX.';
      else if(file && file.size > CV_MAX_BYTES) message = 'O currículo precisa ter no máximo 5 MB.';
      input.setCustomValidity(message);
      if(message){ input.reportValidity(); }
    });
  });

  contactPanels.forEach(function(form){
    form.addEventListener('submit', function(event){
      event.preventDefault();
      if(!form.checkValidity()){ form.reportValidity(); return; }

      var subject = form.getAttribute('data-subject') || 'EqrLog — Contato pelo site';
      var body = buildMailBody(form);
      var mailtoUrl = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      window.location.href = mailtoUrl;

      var toast = form.querySelector('.form-toast');
      if(toast){
        toast.classList.add('visible');
        clearTimeout(toast._hideTimer);
        toast._hideTimer = setTimeout(function(){ toast.classList.remove('visible'); }, 7000);
      }
    });
  });

  // --------------------------------------------------------------------
  // Showcase "Do termo ao produto" (glossario.html): abas e setas
  // controlam o mesmo indice de slide — so atua se existir na pagina.
  // --------------------------------------------------------------------
  document.querySelectorAll('.glossary-showcase').forEach(function(root){
    var slides = root.querySelectorAll('.showcase-slide');
    var tabs = root.querySelectorAll('.showcase-tab');
    var prev = root.querySelector('.showcase-arrow-prev');
    var next = root.querySelector('.showcase-arrow-next');
    if(!slides.length) return;
    var current = 0;
    function show(i){
      current = (i + slides.length) % slides.length;
      slides.forEach(function(s, idx){ s.classList.toggle('active', idx === current); });
      tabs.forEach(function(t, idx){ t.classList.toggle('active', idx === current); });
    }
    tabs.forEach(function(tab, idx){ tab.addEventListener('click', function(){ show(idx); }); });
    if(prev) prev.addEventListener('click', function(){ show(current - 1); });
    if(next) next.addEventListener('click', function(){ show(current + 1); });
  });

  // --------------------------------------------------------------------
  // Tiles de "Escolha seu caminho" (carreiras.html): clicar pre-seleciona
  // a area no formulario de candidatura e rola ate ele. So atua se os
  // elementos existirem na pagina (nao interfere nas outras).
  // --------------------------------------------------------------------
  document.querySelectorAll('.path-tile[data-area]').forEach(function(tile){
    tile.addEventListener('click', function(){
      var area = tile.getAttribute('data-area');
      var select = document.getElementById('c-area');
      if(select && area){
        select.value = area;
        select.dispatchEvent(new Event('change'));
      }
      var form = document.getElementById('painel-carreiras');
      if(form){
        form.scrollIntoView({ behavior: 'smooth', block: 'center' });
        var nameField = document.getElementById('c-nome');
        if(nameField) setTimeout(function(){ nameField.focus(); }, 450);
      }
    });
  });

  // --------------------------------------------------------------------
  // Scrollspy: destaca na nav a secao visivel (so atua se existirem
  // links com data-nav apontando pra ids presentes na pagina atual)
  // --------------------------------------------------------------------
  var navLinks = document.querySelectorAll('.nav-links a[data-nav]');
  var spySections = [];
  navLinks.forEach(function(link){
    var el = document.getElementById(link.getAttribute('data-nav'));
    if(el) spySections.push(el);
  });
  if(spySections.length && 'IntersectionObserver' in window){
    var spyObs = new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting) return;
        var id = entry.target.id;
        navLinks.forEach(function(link){ link.classList.toggle('active', link.getAttribute('data-nav') === id); });
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    spySections.forEach(function(el){ spyObs.observe(el); });
  }

  // --------------------------------------------------------------------
  // Terminal com efeito de "digitação" — usado na secao Empresa. So roda
  // quando a secao entra na tela (mesma logica de scroll-reveal).
  // --------------------------------------------------------------------
  function typeTerminal(container){
    var lines = container.querySelectorAll('.terminal-line');
    var idx = 0;
    function typeLine(){
      if(idx >= lines.length) return;
      var line = lines[idx];
      var isCmd = line.hasAttribute('data-cmd');
      var text = line.getAttribute(isCmd ? 'data-cmd' : 'data-out') || '';
      var promptHtml = isCmd
        ? '<span class="prompt">$</span> '
        : '<span class="prompt" style="color:var(--muted)">&gt;</span> ';
      line.innerHTML = promptHtml + '<span class="out"></span><span class="terminal-cursor"></span>';
      var outEl = line.querySelector('.out');
      var cursorEl = line.querySelector('.terminal-cursor');
      var charIdx = 0;
      var speed = isCmd ? 42 : 10;
      (function step(){
        if(charIdx <= text.length){
          outEl.textContent = text.slice(0, charIdx);
          charIdx++;
          setTimeout(step, speed);
        } else {
          if(cursorEl) cursorEl.remove();
          idx++;
          setTimeout(typeLine, isCmd ? 240 : 380);
        }
      })();
    }
    typeLine();
  }

  var terminals = document.querySelectorAll('.terminal-body[data-typewriter]');
  if(terminals.length){
    if(REDUCE_MOTION || !('IntersectionObserver' in window)){
      terminals.forEach(function(el){
        el.querySelectorAll('.terminal-line').forEach(function(line){
          var isCmd = line.hasAttribute('data-cmd');
          var text = line.getAttribute(isCmd ? 'data-cmd' : 'data-out') || '';
          line.innerHTML = (isCmd ? '<span class="prompt">$</span> ' : '<span class="prompt" style="color:var(--muted)">&gt;</span> ') + '<span class="out">' + text + '</span>';
        });
      });
    } else {
      var termObs = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if(entry.isIntersecting){
            typeTerminal(entry.target);
            termObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.4 });
      terminals.forEach(function(el){ termObs.observe(el); });
    }
  }

  /* .story-zone-img (frota, carreiras, privacidade) usa background-attachment:fixed
     — parallax em CSS puro, sem JS. */

  // --------------------------------------------------------------------
  // Botoes "magneticos": deslocam levemente em direcao ao cursor no hover
  // --------------------------------------------------------------------
  if(FINE_POINTER && !REDUCE_MOTION){
    document.querySelectorAll('.magnetic').forEach(function(el){
      el.addEventListener('mousemove', function(e){
        var rect = el.getBoundingClientRect();
        var relX = e.clientX - rect.left - rect.width / 2;
        var relY = e.clientY - rect.top - rect.height / 2;
        el.style.transform = 'translate(' + (relX * 0.25) + 'px,' + (relY * 0.35) + 'px)';
      });
      el.addEventListener('mouseleave', function(){ el.style.transform = ''; });
    });
  }
})();
