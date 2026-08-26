/**
 * Cliente HTTP para a API do EqrLog.
 *
 * Decisao de seguranca: o access token JWT vive APENAS em memoria (variavel
 * de modulo), nunca em localStorage/sessionStorage — assim um XSS no
 * frontend nao consegue exfiltrar um token de longa duracao lendo o storage.
 * O refresh token fica em um cookie httpOnly (o JS nunca o ve). Ao recarregar
 * a pagina, `restoreSession()` troca o cookie por um novo access token antes
 * de qualquer chamada autenticada.
 */
(function () {
  const BASE_URL = window.EQRLOG_CONFIG.API_BASE_URL;

  let accessToken = null;
  let currentUser = null;
  let refreshInFlight = null;

  class ApiError extends Error {
    constructor(message, { status, code, requestId, details } = {}) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.requestId = requestId;
      this.details = details;
    }
  }

  async function parseJsonSafe(response) {
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  function toApiError(response, body) {
    const message = body?.error?.message || `Erro inesperado (HTTP ${response.status})`;
    return new ApiError(message, {
      status: response.status,
      code: body?.error?.code || "UNKNOWN_ERROR",
      requestId: body?.error?.requestId || response.headers.get("x-request-id") || undefined,
      details: body?.error?.details,
    });
  }

  /** Faz POST /auth/refresh usando o cookie httpOnly. Retorna true se conseguiu um novo access token. */
  async function refreshSession() {
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${BASE_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "X-Requested-With": "eqrlog-frontend" },
        });
        const body = await parseJsonSafe(response);
        if (!response.ok) {
          accessToken = null;
          return false;
        }
        accessToken = body?.data?.accessToken || null;
        return !!accessToken;
      } catch {
        accessToken = null;
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();

    return refreshInFlight;
  }

  /**
   * Executa uma chamada autenticada. Em caso de 401 (access token expirado),
   * tenta UMA vez renovar via refreshSession() e repete a chamada original —
   * transparente para quem chama apiFetch.
   */
  async function apiFetch(path, { method = "GET", body, retry = true } = {}) {
    const headers = { "X-Requested-With": "eqrlog-frontend" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (accessToken) headers["Authorization"] = `Bearer ${accessToken}`;

    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: "include",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (response.status === 401 && retry) {
      const renewed = await refreshSession();
      if (renewed) return apiFetch(path, { method, body, retry: false });
    }

    const parsedBody = await parseJsonSafe(response);
    if (!response.ok) throw toApiError(response, parsedBody);
    return parsedBody;
  }

  const EqrLogApi = {
    ApiError,

    async register({ name, email, password, website }) {
      return apiFetch("/auth/register", { method: "POST", body: { name, email, password, website } });
    },

    async login({ email, password }) {
      const result = await apiFetch("/auth/login", { method: "POST", body: { email, password } });
      accessToken = result?.data?.accessToken || null;
      currentUser = result?.data?.user || null;
      return result.data;
    },

    async logout() {
      try {
        await apiFetch("/auth/logout", { method: "POST" });
      } finally {
        accessToken = null;
        currentUser = null;
      }
    },

    /** Chamado uma vez ao carregar qualquer pagina protegida. */
    async restoreSession() {
      const ok = await refreshSession();
      if (!ok) return null;
      const me = await apiFetch("/auth/me");
      currentUser = me.data;
      return currentUser;
    },

    getCurrentUser() {
      return currentUser;
    },

    isAuthenticated() {
      return !!accessToken;
    },

    // --- despesas ---
    async createExpense(payload) {
      return apiFetch("/expenses", { method: "POST", body: payload });
    },

    async listExpenses(filters = {}) {
      const query = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") query.set(key, value);
      });
      const qs = query.toString();
      return apiFetch(`/expenses${qs ? `?${qs}` : ""}`);
    },

    async getExpenseSummary() {
      return apiFetch("/expenses/summary");
    },

    async updateExpenseStatus(id, status) {
      return apiFetch(`/expenses/${id}/status`, { method: "PATCH", body: { status } });
    },

    async deleteExpense(id) {
      return apiFetch(`/expenses/${id}`, { method: "DELETE" });
    },
  };

  window.EqrLogApi = EqrLogApi;
})();
