import { Email } from "@domain/value-objects/Email";
import { AccountInactiveError, AccountLockedError } from "@domain/errors/DomainErrors";

export type Role = "ADMIN" | "MANAGER" | "USER";

export interface UserProps {
  id: string;
  name: string;
  email: Email;
  passwordHash: string;
  role: Role;
  isActive: boolean;
  failedLoginAttempts: number;
  /** Inicio da janela em que failedLoginAttempts esta sendo contado (null = sem falhas recentes). */
  failedLoginWindowStart: Date | null;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Bloqueio de conta por forca bruta: MAX_FAILED_ATTEMPTS falhas dentro de
 * uma janela de FAILURE_WINDOW_MINUTES bloqueiam a conta por
 * LOCK_DURATION_MINUTES.
 *
 * O limite e alto de proposito: o bloqueio por conta e a rede de seguranca
 * contra ataque DISTRIBUIDO (muitos IPs). Contra um IP so quem segura e o
 * rate limit por IP (LOGIN_RATE_LIMIT_MAX, padrao 8 a cada 15 min). Se o
 * limite aqui fosse menor que o que um IP consegue tentar numa janela, um
 * atacante sozinho travaria a conta de qualquer pessoa so sabendo o e-mail.
 * Por isso MAX_FAILED_ATTEMPTS precisa ficar acima de 2x LOGIN_RATE_LIMIT_MAX
 * (duas janelas de rate limit desalinhadas cabem numa janela daqui).
 */
const MAX_FAILED_ATTEMPTS = 20;
const FAILURE_WINDOW_MINUTES = 15;
const LOCK_DURATION_MINUTES = 15;

/**
 * Entidade User: concentra as regras de conta/bloqueio por forca bruta.
 * A camada de aplicacao (use cases) orquestra, mas a REGRA em si (quando
 * bloquear, por quanto tempo) vive aqui, nao espalhada em controllers.
 */
export class User {
  private props: UserProps;

  private constructor(props: UserProps) {
    this.props = props;
  }

  static create(props: Omit<UserProps, "failedLoginAttempts" | "failedLoginWindowStart" | "lockedUntil" | "lastLoginAt">): User {
    return new User({ ...props, failedLoginAttempts: 0, failedLoginWindowStart: null, lockedUntil: null, lastLoginAt: null });
  }

  static reconstitute(props: UserProps): User {
    return new User(props);
  }

  get id() { return this.props.id; }
  get name() { return this.props.name; }
  get email() { return this.props.email; }
  get passwordHash() { return this.props.passwordHash; }
  get role() { return this.props.role; }
  get isActive() { return this.props.isActive; }
  get failedLoginAttempts() { return this.props.failedLoginAttempts; }
  get lockedUntil() { return this.props.lockedUntil; }

  isLocked(now: Date = new Date()): boolean {
    return !!this.props.lockedUntil && this.props.lockedUntil.getTime() > now.getTime();
  }

  /** Lanca se a conta nao puder autenticar no momento (inativa ou bloqueada). */
  assertCanAuthenticate(now: Date = new Date()): void {
    if (!this.props.isActive) throw new AccountInactiveError();
    if (this.isLocked(now)) {
      const minutesLeft = Math.ceil((this.props.lockedUntil!.getTime() - now.getTime()) / 60000);
      throw new AccountLockedError(minutesLeft);
    }
  }

  registerFailedLogin(now: Date = new Date()): void {
    // falhas antigas (fora da janela) nao contam mais — sem isso, erros
    // espalhados ao longo de dias acabariam bloqueando a conta.
    const windowStart = this.props.failedLoginWindowStart;
    if (!windowStart || now.getTime() - windowStart.getTime() >= FAILURE_WINDOW_MINUTES * 60_000) {
      this.props.failedLoginAttempts = 0;
      this.props.failedLoginWindowStart = now;
    }

    this.props.failedLoginAttempts += 1;
    if (this.props.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      this.props.lockedUntil = new Date(now.getTime() + LOCK_DURATION_MINUTES * 60_000);
      // zera ao bloquear: quando o bloqueio expirar a conta volta "limpa",
      // em vez de um unico erro seguinte bloquear de novo na hora.
      this.props.failedLoginAttempts = 0;
      this.props.failedLoginWindowStart = null;
    }
  }

  registerSuccessfulLogin(now: Date = new Date()): void {
    this.props.failedLoginAttempts = 0;
    this.props.failedLoginWindowStart = null;
    this.props.lockedUntil = null;
    this.props.lastLoginAt = now;
  }

  toPersistence(): UserProps {
    return { ...this.props };
  }

  /** Representacao segura para respostas HTTP — NUNCA inclui passwordHash. */
  toPublic() {
    return {
      id: this.props.id,
      name: this.props.name,
      email: this.props.email.toString(),
      role: this.props.role,
      isActive: this.props.isActive,
      lastLoginAt: this.props.lastLoginAt,
      createdAt: this.props.createdAt,
    };
  }
}
