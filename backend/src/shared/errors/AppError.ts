/**
 * Erro base de toda a aplicacao. Erros que estendem AppError sao "esperados"
 * (regra de negocio, verificacao de seguranca, servico indisponivel) e o errorHandler sabe convertê-los
 * na resposta HTTP correta sem vazar detalhes internos. Qualquer erro que NAO
 * estenda AppError e tratado como falha inesperada (500, sem detalhes ao cliente).
 */
export abstract class AppError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;
  readonly isOperational = true;
  readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ForbiddenError extends AppError {
  readonly statusCode = 403;
  readonly code = "FORBIDDEN";
  constructor(message = "Voce nao tem permissao para executar esta acao") {
    super(message);
  }
}

export class ServiceUnavailableError extends AppError {
  readonly statusCode = 503;
  readonly code = "SERVICE_UNAVAILABLE";
  constructor(message = "Servico temporariamente indisponivel") {
    super(message);
  }
}
