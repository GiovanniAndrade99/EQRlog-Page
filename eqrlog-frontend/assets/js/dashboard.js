/** Lógica da página dashboard.html: sessão, resumo, formulário, listagem, filtros, ações. */
(function () {
  const { CATEGORY_LABELS, STATUS_LABELS, showToast, describeError, formatCurrencyFromCents, formatDate } = window.EqrLogUI;
  const Api = window.EqrLogApi;

  const state = {
    user: null,
    page: 1,
    pageSize: 10,
    total: 0,
    filters: { status: "", category: "" },
  };

  const els = {
    userName: document.getElementById("user-name"),
    userRole: document.getElementById("user-role"),
    logoutBtn: document.getElementById("logout-btn"),
    summaryCards: document.getElementById("summary-cards"),
    expenseForm: document.getElementById("expense-form"),
    expenseSubmit: document.getElementById("expense-submit"),
    categorySelect: document.getElementById("expense-category"),
    filterStatus: document.getElementById("filter-status"),
    filterCategory: document.getElementById("filter-category"),
    filterReset: document.getElementById("filter-reset"),
    tbody: document.getElementById("expenses-tbody"),
    empty: document.getElementById("expenses-empty"),
    paginationInfo: document.getElementById("pagination-info"),
    pagePrev: document.getElementById("page-prev"),
    pageNext: document.getElementById("page-next"),
    newExpenseToggle: document.getElementById("new-expense-toggle"),
    newExpenseCaret: document.getElementById("new-expense-caret"),
  };

  const CAN_APPROVE = new Set(["ADMIN", "MANAGER"]);

  function populateSelects() {
    Object.entries(CATEGORY_LABELS).forEach(([value, label]) => {
      els.categorySelect.add(new Option(label, value));
      els.filterCategory.add(new Option(label, value));
    });
    Object.entries(STATUS_LABELS).forEach(([value, label]) => {
      els.filterStatus.add(new Option(label, value));
    });
  }

  function renderUser(user) {
    els.userName.textContent = user.name;
    els.userRole.textContent = user.role;
  }

  async function loadSummary() {
    try {
      const { data } = await Api.getExpenseSummary();
      const byStatusTotal = (status) =>
        data.rows.filter((r) => r.status === status).reduce((sum, r) => sum + r.totalCents, 0);

      const cards = [
        { label: "Total geral", value: formatCurrencyFromCents(data.totalCents), cls: "cyan" },
        { label: "Pendentes", value: formatCurrencyFromCents(byStatusTotal("PENDING")), cls: "orange" },
        { label: "Aprovadas", value: formatCurrencyFromCents(byStatusTotal("APPROVED")), cls: "cyan" },
        { label: "Pagas", value: formatCurrencyFromCents(byStatusTotal("PAID")), cls: "green" },
      ];

      els.summaryCards.innerHTML = cards
        .map((c) => `
          <div class="card stat-card">
            <div class="stat-label">${c.label}</div>
            <div class="stat-value ${c.cls}">${c.value}</div>
          </div>`)
        .join("");
    } catch (err) {
      const { message, requestId } = describeError(err);
      showToast(`Falha ao carregar resumo: ${message}`, { type: "error", requestId });
    }
  }

  function actionButtons(expense) {
    const buttons = [];
    const isOwner = expense.requesterId === state.user.id;
    const canApprove = CAN_APPROVE.has(state.user.role);

    if (canApprove && expense.status === "PENDING") {
      buttons.push(`<button class="btn btn-success btn-sm" data-action="approve" data-id="${expense.id}">Aprovar</button>`);
      buttons.push(`<button class="btn btn-danger btn-sm" data-action="reject" data-id="${expense.id}">Rejeitar</button>`);
    }
    if (canApprove && expense.status === "APPROVED") {
      buttons.push(`<button class="btn btn-success btn-sm" data-action="pay" data-id="${expense.id}">Marcar como paga</button>`);
    }
    if ((isOwner || state.user.role === "ADMIN") && expense.status === "PENDING") {
      buttons.push(`<button class="btn btn-secondary btn-sm" data-action="delete" data-id="${expense.id}">Remover</button>`);
    }
    return buttons.join("");
  }

  function renderExpenses(items) {
    if (!items.length) {
      els.tbody.innerHTML = "";
      els.empty.style.display = "";
      return;
    }
    els.empty.style.display = "none";
    els.tbody.innerHTML = items
      .map(
        (e) => `
        <tr>
          <td class="description">${window.EqrLogUI.escapeHtml(e.description)}</td>
          <td>${CATEGORY_LABELS[e.category] || e.category}</td>
          <td class="mono">${e.amountFormatted}</td>
          <td><span class="badge badge-${e.status}">${STATUS_LABELS[e.status] || e.status}</span></td>
          <td class="muted">${formatDate(e.createdAt)}</td>
          <td class="actions">${actionButtons(e)}</td>
        </tr>`,
      )
      .join("");
  }

  function updatePaginationInfo() {
    const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
    els.paginationInfo.textContent = `Página ${state.page} de ${totalPages} · ${state.total} despesa(s)`;
    els.pagePrev.disabled = state.page <= 1;
    els.pageNext.disabled = state.page >= totalPages;
  }

  async function loadExpenses() {
    els.tbody.innerHTML = `<tr><td colspan="6"><div class="skeleton" style="height:20px;"></div></td></tr>`;
    try {
      const { data, meta } = await Api.listExpenses({
        status: state.filters.status,
        category: state.filters.category,
        page: state.page,
        pageSize: state.pageSize,
      });
      state.total = meta.total;
      renderExpenses(data);
      updatePaginationInfo();
    } catch (err) {
      const { message, requestId } = describeError(err);
      showToast(`Falha ao carregar despesas: ${message}`, { type: "error", requestId });
      els.tbody.innerHTML = "";
      els.empty.style.display = "";
    }
  }

  function refreshAll() {
    return Promise.all([loadSummary(), loadExpenses()]);
  }

  // --- eventos ---

  els.logoutBtn.addEventListener("click", async () => {
    await Api.logout();
    window.location.href = "login.html";
  });

  els.newExpenseToggle.addEventListener("click", () => {
    const form = els.expenseForm;
    const collapsed = form.style.display === "none";
    form.style.display = collapsed ? "" : "none";
    els.newExpenseCaret.textContent = collapsed ? "▾" : "▸";
  });

  els.expenseForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = els.expenseSubmit;
    const label = button.querySelector(".btn-label");
    button.disabled = true;
    label.innerHTML = '<span class="spinner"></span> Salvando…';

    try {
      const description = document.getElementById("expense-description").value;
      const amountReais = parseFloat(document.getElementById("expense-amount").value);
      const category = els.categorySelect.value;
      const notes = document.getElementById("expense-notes").value;

      await Api.createExpense({
        description,
        amountCents: Math.round(amountReais * 100),
        category,
        notes: notes || undefined,
      });

      showToast("Despesa registrada com sucesso.", { type: "success" });
      els.expenseForm.reset();
      state.page = 1;
      await refreshAll();
    } catch (err) {
      const { message, requestId } = describeError(err);
      showToast(message, { type: "error", requestId });
    } finally {
      button.disabled = false;
      label.textContent = "Registrar despesa";
    }
  });

  els.filterStatus.addEventListener("change", () => {
    state.filters.status = els.filterStatus.value;
    state.page = 1;
    loadExpenses();
  });
  els.filterCategory.addEventListener("change", () => {
    state.filters.category = els.filterCategory.value;
    state.page = 1;
    loadExpenses();
  });
  els.filterReset.addEventListener("click", () => {
    els.filterStatus.value = "";
    els.filterCategory.value = "";
    state.filters = { status: "", category: "" };
    state.page = 1;
    loadExpenses();
  });

  els.pagePrev.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      loadExpenses();
    }
  });
  els.pageNext.addEventListener("click", () => {
    state.page += 1;
    loadExpenses();
  });

  els.tbody.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    button.disabled = true;

    try {
      if (action === "approve") await Api.updateExpenseStatus(id, "APPROVED");
      else if (action === "reject") await Api.updateExpenseStatus(id, "REJECTED");
      else if (action === "pay") await Api.updateExpenseStatus(id, "PAID");
      else if (action === "delete") {
        if (!confirm("Remover esta despesa? Esta ação não pode ser desfeita.")) {
          button.disabled = false;
          return;
        }
        await Api.deleteExpense(id);
      }
      showToast("Ação concluída.", { type: "success" });
      await refreshAll();
    } catch (err) {
      const { message, requestId } = describeError(err);
      showToast(message, { type: "error", requestId });
      button.disabled = false;
    }
  });

  // --- inicialização ---
  (async function init() {
    populateSelects();
    els.expenseForm.style.display = "none";
    els.newExpenseCaret.textContent = "▸";

    const user = await Api.restoreSession().catch(() => null);
    if (!user) {
      window.location.href = "login.html";
      return;
    }
    state.user = user;
    renderUser(user);
    await refreshAll();
  })();
})();
