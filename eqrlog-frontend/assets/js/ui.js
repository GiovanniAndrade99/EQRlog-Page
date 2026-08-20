/** Helpers de UI compartilhados entre login.html e dashboard.html. */
(function () {
  const CATEGORY_LABELS = {
    FUEL: "Combustível",
    TOLL: "Pedágio",
    MAINTENANCE: "Manutenção",
    DRIVER_REIMBURSEMENT: "Reembolso de motorista",
    INSURANCE: "Seguro",
    SALARY: "Salário",
    ADMINISTRATIVE: "Administrativo",
    OTHER: "Outros",
  };

  const STATUS_LABELS = {
    PENDING: "Pendente",
    APPROVED: "Aprovada",
    REJECTED: "Rejeitada",
    PAID: "Paga",
  };

  function ensureToastStack() {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    return stack;
  }

  /** Exibe um toast. Se `requestId` for passado, mostra-o — essencial para o usuário reportar o erro ao suporte. */
  function showToast(message, { type = "success", requestId } = {}) {
    const stack = ensureToastStack();
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <div>${escapeHtml(message)}</div>
      ${requestId ? `<div class="req-id">requestId: ${escapeHtml(requestId)}</div>` : ""}
    `;
    stack.appendChild(toast);
    setTimeout(() => toast.remove(), 6000);
  }

  /** Extrai uma mensagem amigável + requestId de qualquer erro (ApiError ou erro genérico de rede). */
  function describeError(err) {
    if (err instanceof window.EqrLogApi.ApiError) {
      return { message: err.message, requestId: err.requestId };
    }
    return { message: "Não foi possível conectar ao servidor. Verifique sua conexão.", requestId: undefined };
  }

  function formatCurrencyFromCents(cents) {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((cents || 0) / 100);
  }

  function formatDate(value) {
    if (!value) return "—";
    return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  window.EqrLogUI = {
    CATEGORY_LABELS,
    STATUS_LABELS,
    showToast,
    describeError,
    formatCurrencyFromCents,
    formatDate,
    escapeHtml,
  };
})();
