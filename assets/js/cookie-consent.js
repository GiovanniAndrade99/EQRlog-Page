(function () {
  var GA_ID = 'G-8RSRH47M1W';
  var STORAGE_KEY = 'eqrlog_cookie_consent';

  function getConsent() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function setConsent(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) {}
  }

  function loadAnalytics() {
    if (window.__eqrGaLoaded) return;
    window.__eqrGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
  }

  function showBanner() {
    var banner = document.createElement('div');
    banner.className = 'cookie-consent';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Consentimento de cookies');
    banner.innerHTML =
      '<p>Usamos cookies de análise (Google Analytics) para entender como o site é usado. ' +
      'Aceitar ou recusar não muda em nada sua navegação. <a href="privacidade.html">Saiba mais</a>.</p>' +
      '<div class="cookie-consent-actions">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-consent="reject">Recusar</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-consent="accept">Aceitar</button>' +
      '</div>';
    document.body.appendChild(banner);

    banner.addEventListener('click', function (e) {
      var action = e.target.getAttribute('data-consent');
      if (!action) return;
      if (action === 'accept') {
        setConsent('accepted');
        loadAnalytics();
      } else {
        setConsent('rejected');
      }
      banner.classList.add('is-closing');
      setTimeout(function () { banner.remove(); }, 250);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var consent = getConsent();
    if (consent === 'accepted') {
      loadAnalytics();
    } else if (consent !== 'rejected') {
      showBanner();
    }
  });
})();
