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
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const MAX_FAILED_ATTEMPTS = 5;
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

  static create(props: Omit<UserProps, "failedLoginAttempts" | "lockedUntil" | "lastLoginAt">): User {
    return new User({ ...props, failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: null });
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
    this.props.failedLoginAttempts += 1;
    if (this.props.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      this.props.lockedUntil = new Date(now.getTime() + LOCK_DURATION_MINUTES * 60_000);
    }
  }

  registerSuccessfulLogin(now: Date = new Date()): void {
    this.props.failedLoginAttempts = 0;
    this.props.lockedUntil = null;
    this.props.lastLoginAt = now;
  }

  hasAnyRole(...roles: Role[]): boolean {
    return roles.includes(this.props.role);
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
