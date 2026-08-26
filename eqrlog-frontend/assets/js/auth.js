/** Lógica da página login.html: alterna abas, envia login/cadastro, trata erros. */
(function () {
  document.getElementById("year").textContent = new Date().getFullYear();

  const tabs = document.querySelectorAll(".auth-tab");
  const panels = { login: document.getElementById("login-form"), register: document.getElementById("register-form") };
  const alertBox = document.getElementById("alert-box");

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const target = tab.dataset.tab;
      Object.entries(panels).forEach(([name, el]) => {
        el.style.display = name === target ? "" : "none";
      });
      hideAlert();
    });
  });

  function showAlert(message, requestId) {
    alertBox.innerHTML = `${window.EqrLogUI.escapeHtml(message)}${requestId ? `<span class="req-id">requestId: ${window.EqrLogUI.escapeHtml(requestId)}</span>` : ""}`;
    alertBox.classList.add("visible");
  }

  function hideAlert() {
    alertBox.classList.remove("visible");
  }

  function setLoading(button, loading) {
    button.disabled = loading;
    button.querySelector(".btn-label").innerHTML = loading ? '<span class="spinner"></span> Aguarde…' : button.dataset.label;
  }

  document.getElementById("login-submit").dataset.label = "Entrar";
  document.getElementById("register-submit").dataset.label = "Criar conta";

  document.getElementById("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert();
    const button = document.getElementById("login-submit");
    setLoading(button, true);
    try {
      const email = document.getElementById("login-email").value;
      const password = document.getElementById("login-password").value;
      await window.EqrLogApi.login({ email, password });
      window.location.href = "dashboard.html";
    } catch (err) {
      const { message, requestId } = window.EqrLogUI.describeError(err);
      showAlert(message, requestId);
    } finally {
      setLoading(button, false);
    }
  });

  document.getElementById("register-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert();
    const button = document.getElementById("register-submit");
    setLoading(button, true);
    try {
      const name = document.getElementById("register-name").value;
      const email = document.getElementById("register-email").value;
      const password = document.getElementById("register-password").value;
      // honeypot: campo escondido que so bot preenche — vai junto pro backend decidir
      const website = document.getElementById("register-website").value;
      await window.EqrLogApi.register({ name, email, password, website });
      window.EqrLogUI.showToast("Conta criada com sucesso! Faça login para continuar.", { type: "success" });
      document.querySelector('.auth-tab[data-tab="login"]').click();
      document.getElementById("login-email").value = email;
    } catch (err) {
      const { message, requestId } = window.EqrLogUI.describeError(err);
      showAlert(message, requestId);
    } finally {
      setLoading(button, false);
    }
  });

  // Se já existir uma sessão válida (cookie de refresh ainda ativo), pula direto para o dashboard.
  window.EqrLogApi.restoreSession().then((user) => {
    if (user) window.location.href = "dashboard.html";
  });
})();
