import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Contexto propagado por toda a duracao de uma requisicao HTTP,
 * independente de quantas camadas (controller -> use case -> repository)
 * a chamada atravessa. E isso que permite que TODO log emitido durante
 * o processamento de uma requisicao carregue o mesmo requestId, sem
 * precisar passar esse valor manualmente por cada funcao/metodo.
 */
export interface RequestContext {
  requestId: string;
  userId?: string;
  route?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const requestContext = {
  /** Executa `fn` dentro de um novo contexto isolado (chamado pelo middleware de requestId). */
  run<T>(context: RequestContext, fn: () => T): T {
    return storage.run(context, fn);
  },

  /** Contexto da requisicao atual, se houver (undefined fora de uma requisicao HTTP). */
  get(): RequestContext | undefined {
    return storage.getStore();
  },

  get requestId(): string | undefined {
    return storage.getStore()?.requestId;
  },

  get userId(): string | undefined {
    return storage.getStore()?.userId;
  },

  /** Associa o usuario autenticado ao contexto corrente (chamado pelo middleware de auth). */
  setUserId(userId: string): void {
    const store = storage.getStore();
    if (store) store.userId = userId;
  },

  setRoute(route: string): void {
    const store = storage.getStore();
    if (store) store.route = route;
  },
};
