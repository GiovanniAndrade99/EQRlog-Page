import { describe, expect, it, beforeEach } from "vitest";
import { LoginUseCase } from "@application/use-cases/auth/LoginUseCase";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { IRefreshTokenRepository, RefreshTokenRecord } from "@domain/repositories/IRefreshTokenRepository";
import { IHasher } from "@application/interfaces/IHasher";
import { ITokenService, AccessTokenPayload } from "@application/interfaces/ITokenService";
import { User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";
import { InvalidCredentialsError, AccountLockedError } from "@domain/errors/DomainErrors";

/**
 * Fakes em memoria — nenhuma dependencia de banco de dados real.
 * E isto que a Clean Architecture compra: a regra de negocio (bloqueio de
 * conta apos N tentativas, mensagem generica de erro, etc.) e testada em
 * milissegundos, sem subir Postgres.
 */
class InMemoryUserRepository implements IUserRepository {
  private users = new Map<string, User>();

  seed(user: User) {
    this.users.set(user.id, user);
  }

  async findById(id: string) {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: Email) {
    for (const u of this.users.values()) if (u.email.equals(email)) return u;
    return null;
  }

  async save(user: User) {
    this.users.set(user.id, user);
  }

  async update(user: User) {
    this.users.set(user.id, user);
  }
}

class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  private tokens: RefreshTokenRecord[] = [];

  async create(data: Omit<RefreshTokenRecord, "id" | "createdAt" | "revokedAt" | "replacedByTokenHash">) {
    const record: RefreshTokenRecord = { ...data, id: String(this.tokens.length + 1), createdAt: new Date(), revokedAt: null, replacedByTokenHash: null };
    this.tokens.push(record);
    return record;
  }

  async findByTokenHash(tokenHash: string) {
    return this.tokens.find((t) => t.tokenHash === tokenHash) ?? null;
  }

  async revoke(tokenHash: string, replacedByTokenHash?: string) {
    const token = this.tokens.find((t) => t.tokenHash === tokenHash);
    if (token) {
      token.revokedAt = new Date();
      token.replacedByTokenHash = replacedByTokenHash ?? null;
    }
  }

  async revokeAllForUser(userId: string) {
    for (const t of this.tokens) if (t.userId === userId && !t.revokedAt) t.revokedAt = new Date();
  }
}

/** Hasher fake: senha valida e sempre "correct-password". */
class FakeHasher implements IHasher {
  async hash(plain: string) {
    return `hashed:${plain}`;
  }
  async compare(plain: string, hash: string) {
    return hash === `hashed:${plain}`;
  }
}

class FakeTokenService implements ITokenService {
  signAccessToken(payload: AccessTokenPayload) {
    return `access:${payload.sub}`;
  }
  verifyAccessToken(): AccessTokenPayload {
    throw new Error("not used in this test");
  }
  generateRefreshTokenValue() {
    return `refresh-${Math.random()}`;
  }
  hashRefreshToken(rawToken: string) {
    return `hash:${rawToken}`;
  }
}

describe("LoginUseCase", () => {
  let userRepository: InMemoryUserRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let hasher: FakeHasher;
  let tokenService: FakeTokenService;
  let useCase: LoginUseCase;

  beforeEach(async () => {
    userRepository = new InMemoryUserRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    hasher = new FakeHasher();
    tokenService = new FakeTokenService();
    useCase = new LoginUseCase(userRepository, refreshTokenRepository, hasher, tokenService, 7 * 24 * 60 * 60 * 1000);

    const now = new Date();
    const user = User.create({
      id: "user-1",
      name: "Motorista Teste",
      email: Email.create("driver@eqrlog.com"),
      passwordHash: await hasher.hash("correct-password"),
      role: "USER",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    userRepository.seed(user);
  });

  it("autentica com credenciais corretas e retorna tokens", async () => {
    const result = await useCase.execute({ email: "driver@eqrlog.com", password: "correct-password", ip: "127.0.0.1", userAgent: "vitest" });
    expect(result.accessToken).toBe("access:user-1");
    expect(result.user.email).toBe("driver@eqrlog.com");
  });

  it("rejeita senha errada com mensagem generica", async () => {
    await expect(
      useCase.execute({ email: "driver@eqrlog.com", password: "wrong-password", ip: "127.0.0.1", userAgent: "vitest" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("rejeita e-mail inexistente com a MESMA mensagem generica (anti-enumeracao)", async () => {
    await expect(
      useCase.execute({ email: "nao-existe@eqrlog.com", password: "qualquer-coisa", ip: "127.0.0.1", userAgent: "vitest" }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("bloqueia a conta apos 5 tentativas com senha errada", async () => {
    for (let i = 0; i < 5; i++) {
      await expect(
        useCase.execute({ email: "driver@eqrlog.com", password: "wrong-password", ip: "127.0.0.1", userAgent: "vitest" }),
      ).rejects.toBeInstanceOf(InvalidCredentialsError);
    }

    // Mesmo com a senha CORRETA agora, a conta deve estar bloqueada.
    await expect(
      useCase.execute({ email: "driver@eqrlog.com", password: "correct-password", ip: "127.0.0.1", userAgent: "vitest" }),
    ).rejects.toBeInstanceOf(AccountLockedError);
  });
});
