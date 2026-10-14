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
  var closeDropdowns = function(){
    document.querySelectorAll('.nav-dropdown.open').forEach(function(dd){ dd.classList.remove('open'); });
  };
  document.querySelectorAll('.nav-dropdown').forEach(function(dd){
    var trigger = dd.querySelector('.nav-dropdown-trigger');
    if(!trigger) return;
    trigger.addEventListener('click', function(event){
      event.stopPropagation();
      if(dd.classList.contains('open')){
        // ja fixado aberto por clique: novo clique fecha (mesmo com mouse em cima)
        dd.classList.remove('open');
        dd.classList.add('dismissed');
      } else {
        dd.classList.remove('dismissed');
        dd.classList.add('open');
      }
    });
    dd.addEventListener('mouseleave', function(){ dd.classList.remove('dismissed'); });
  });
  document.addEventListener('click', closeDropdowns);
  document.addEventListener('keydown', function(event){
    if(event.key === 'Escape') closeDropdowns();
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
  // Envio dos formularios para a API (POST /api/v1/contact). Protecao
  // contra robo: reCAPTCHA v3 (invisivel) + campo-armadilha "website".
  // O script do Google so e carregado quando a pessoa comeca a preencher.
  // Se o envio falhar, o aviso oferece o e-mail como plano B.
  // --------------------------------------------------------------------
  var RECAPTCHA_SITE_KEY = '6Ld-n9ktAAAAADDImRRfS223Hg6u4PCRY5JU4e5N'; // chave publica
  // Em desenvolvimento o site (Live Server, porta 5500) e a API (3000) ficam em
  // portas diferentes; em producao a API responde na mesma origem (/api).
  var API_BASE = ((location.hostname === 'localhost' || location.hostname === '127.0.0.1') && location.port !== '3000')
    ? 'http://localhost:3000' : '';
  var FORM_KINDS = { 'painel-parceria': 'PARTNERSHIP', 'painel-cotacao': 'QUOTE', 'painel-duvidas': 'QUESTION', 'painel-carreiras': 'CAREER' };

  var recaptchaPromise = null;
  function loadRecaptcha(){
    if(recaptchaPromise) return recaptchaPromise;
    recaptchaPromise = new Promise(function(resolve, reject){
      var script = document.createElement('script');
      script.src = 'https://www.google.com/recaptcha/api.js?render=' + RECAPTCHA_SITE_KEY;
      script.async = true;
      script.onload = function(){ window.grecaptcha.ready(function(){ resolve(window.grecaptcha); }); };
      script.onerror = function(){ recaptchaPromise = null; reject(new Error('recaptcha')); };
      document.head.appendChild(script);
    });
    return recaptchaPromise;
  }

  // Texto de apoio para o plano B (mailto) — usa o texto do <label> de cada campo.
  function buildMailBody(form){
    var lines = [];
    form.querySelectorAll('input[name]:not([type="checkbox"]):not([name="website"]), select[name], textarea[name]').forEach(function(field){
      var label = form.querySelector('label[for="' + field.id + '"]');
      var text = (label ? label.textContent : field.name).trim();
      var value = field.value.trim();
      if(value) lines.push(text + ': ' + value);
    });
    return lines.join('\n');
  }

  function fieldValue(form, name){
    var field = form.elements[name];
    return field ? field.value.trim() : '';
  }

  // Cotacao: observacoes sao opcionais, entao a mensagem gravada e um resumo
  // dos dados do frete (+ observacoes, se houver) — a API exige mensagem.
  function buildQuoteMessage(form){
    var lines = [
      'Origem: ' + fieldValue(form, 'origem'),
      'Destino: ' + fieldValue(form, 'destino'),
      'Carga: ' + fieldValue(form, 'carga'),
      'Coleta: ' + fieldValue(form, 'data'),
      'Peso: ' + fieldValue(form, 'peso') + ' kg'
    ];
    if(fieldValue(form, 'volume')) lines.push('Volume: ' + fieldValue(form, 'volume'));
    if(fieldValue(form, 'mensagem')) lines.push('', fieldValue(form, 'mensagem'));
    return lines.join('\n');
  }

  function buildPayload(form){
    var isQuote = FORM_KINDS[form.id] === 'QUOTE';
    return {
      kind: FORM_KINDS[form.id],
      name: fieldValue(form, 'nome'),
      email: fieldValue(form, 'email'),
      message: isQuote ? buildQuoteMessage(form) : fieldValue(form, 'mensagem'),
      consent: !!(form.elements.consentimento && form.elements.consentimento.checked),
      extra: {
        company: fieldValue(form, 'empresa'),
        profile: fieldValue(form, 'perfil'),
        area: fieldValue(form, 'area'),
        link: fieldValue(form, 'link'),
        phone: fieldValue(form, 'telefone'),
        origin: fieldValue(form, 'origem'),
        destination: fieldValue(form, 'destino'),
        cargoType: fieldValue(form, 'carga'),
        pickupDate: fieldValue(form, 'data'),
        weightKg: fieldValue(form, 'peso'),
        volume: fieldValue(form, 'volume')
      },
      website: fieldValue(form, 'website')
    };
  }

  function showToast(form, text, isError){
    var toast = form.querySelector('.form-toast');
    if(!toast) return;
    toast.textContent = text;
    toast.classList.toggle('error', !!isError);
    if(isError){
      var subject = form.getAttribute('data-subject') || 'EqrLog — Contato pelo site';
      var link = document.createElement('a');
      link.href = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(buildMailBody(form));
      link.textContent = 'Enviar por e-mail';
      toast.appendChild(document.createTextNode(' '));
      toast.appendChild(link);
    }
    toast.classList.add('visible');
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(function(){ toast.classList.remove('visible'); }, isError ? 15000 : 7000);
  }

  contactPanels.forEach(function(form){
    form.addEventListener('focusin', function(){ loadRecaptcha().catch(function(){}); }, { once: true });

    form.addEventListener('submit', function(event){
      event.preventDefault();
      if(!form.checkValidity()){ form.reportValidity(); return; }

      var button = form.querySelector('button[type="submit"]');
      if(button.disabled) return;
      var originalLabel = button.textContent;
      button.disabled = true;
      button.textContent = 'Enviando…';

      loadRecaptcha()
        .then(function(grecaptcha){ return grecaptcha.execute(RECAPTCHA_SITE_KEY, { action: 'contact' }); })
        .then(function(token){
          var payload = buildPayload(form);
          payload.captchaToken = token;
          return fetch(API_BASE + '/api/v1/contact', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        })
        .then(function(response){
          if(response.status === 201){
            form.reset();
            showToast(form, 'Mensagem enviada! Obrigado — respondo em breve no e-mail informado.', false);
          } else if(response.status === 429){
            showToast(form, 'Você já enviou algumas mensagens. Tente de novo mais tarde.', true);
          } else if(response.status === 403){
            showToast(form, 'Não foi possível confirmar que você não é um robô.', true);
          } else {
            showToast(form, 'Não foi possível enviar agora.', true);
          }
        })
        .catch(function(){
          showToast(form, 'Não foi possível enviar agora.', true);
        })
        .then(function(){
          button.disabled = false;
          button.textContent = originalLabel;
        });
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
