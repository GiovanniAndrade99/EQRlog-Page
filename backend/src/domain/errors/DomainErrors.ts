import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from "@shared/errors/AppError";

/** Erros de regra de negocio do dominio EqrLog. Independentes de HTTP/framework. */

export class InvalidEmailError extends ValidationError {
  constructor(email: string) {
    super(`E-mail invalido: ${email}`);
  }
}

export class InvalidMoneyAmountError extends ValidationError {
  constructor(message = "Valor monetario invalido") {
    super(message);
  }
}

export class UserAlreadyExistsError extends ConflictError {
  constructor() {
    // Mensagem deliberadamente generica (nao confirma qual e-mail existe)
    // para nao facilitar enumeracao de contas em fluxos publicos.
    super("Nao foi possivel concluir o cadastro com os dados informados");
  }
}

export class UserNotFoundError extends NotFoundError {
  constructor() {
    super("Usuario");
  }
}

export class InvalidCredentialsError extends UnauthorizedError {
  constructor() {
    // Mesma mensagem para "usuario nao existe", "senha errada" e "conta
    // bloqueada" — nenhuma resposta do login pode revelar qual dos tres foi.
    super("E-mail ou senha invalidos. Apos muitas tentativas erradas, o acesso fica bloqueado por alguns minutos.");
  }
}

export class AccountLockedError extends UnauthorizedError {
  constructor(retryAfterMinutes: number) {
    super(`Conta temporariamente bloqueada por excesso de tentativas. Tente novamente em ${retryAfterMinutes} minuto(s).`);
  }
}

export class AccountInactiveError extends ForbiddenError {
  constructor() {
    super("Esta conta esta desativada. Contate um administrador.");
  }
}

export class InvalidRefreshTokenError extends UnauthorizedError {
  constructor() {
    super("Sessao invalida ou expirada. Faca login novamente.");
  }
}

export class ExpenseNotFoundError extends NotFoundError {
  constructor() {
    super("Despesa");
  }
}

export class InvalidExpenseStatusTransitionError extends ValidationError {
  constructor(from: string, to: string) {
    super(`Nao e possivel mudar o status de "${from}" para "${to}"`);
  }
}

export class ExpenseNotEditableError extends ConflictError {
  constructor() {
    super("Apenas despesas com status PENDING podem ser editadas ou removidas");
  }
}
