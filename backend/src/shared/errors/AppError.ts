/**
 * Erro base de toda a aplicacao. Erros que estendem AppError sao "esperados"
 * (validacao, regra de negocio, autenticacao) e o errorHandler sabe convertê-los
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

export class ValidationError extends AppError {
  readonly statusCode = 400;
  readonly code = "VALIDATION_ERROR";
}

export class UnauthorizedError extends AppError {
  readonly statusCode = 401;
  readonly code = "UNAUTHORIZED";
  constructor(message = "Credenciais invalidas ou ausentes") {
    super(message);
  }
}

export class ForbiddenError extends AppError {
  readonly statusCode = 403;
  readonly code = "FORBIDDEN";
  constructor(message = "Voce nao tem permissao para executar esta acao") {
    super(message);
  }
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;
  readonly code = "NOT_FOUND";
  constructor(resource = "Recurso") {
    super(`${resource} nao encontrado`);
  }
}

export class ConflictError extends AppError {
  readonly statusCode = 409;
  readonly code = "CONFLICT";
}

export class TooManyRequestsError extends AppError {
  readonly statusCode = 429;
  readonly code = "TOO_MANY_REQUESTS";
  constructor(message = "Muitas tentativas. Tente novamente mais tarde.") {
    super(message);
  }
}
