import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { LoginUseCase } from "@application/use-cases/auth/LoginUseCase";
import { RefreshTokenUseCase } from "@application/use-cases/auth/RefreshTokenUseCase";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { IRefreshTokenRepository, RefreshTokenRecord } from "@domain/repositories/IRefreshTokenRepository";
import { IHasher } from "@application/interfaces/IHasher";
import { ITokenService, AccessTokenPayload } from "@application/interfaces/ITokenService";
import { User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";
import { AccountInactiveError, InvalidCredentialsError, InvalidRefreshTokenError } from "@domain/errors/DomainErrors";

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
    const token = this.tokens.find((t) => t.tokenHash === tokenHash && !t.revokedAt);
    if (!token) return false;
    token.revokedAt = new Date();
    token.replacedByTokenHash = replacedByTokenHash ?? null;
    return true;
  }

  async revokeAllForUser(userId: string) {
    for (const t of this.tokens) if (t.userId === userId && !t.revokedAt) t.revokedAt = new Date();
  }

  async deleteExpiredBefore(cutoff: Date) {
    const before = this.tokens.length;
    this.tokens = this.tokens.filter((t) => t.expiresAt >= cutoff);
    return before - this.tokens.length;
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

  const MAX_FAILED_ATTEMPTS = 20;
  const login = (password: string, email = "driver@eqrlog.com") =>
    useCase.execute({ email, password, ip: "127.0.0.1", userAgent: "vitest" });

  async function failTimes(n: number) {
    for (let i = 0; i < n; i++) await expect(login("wrong-password")).rejects.toBeInstanceOf(InvalidCredentialsError);
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it("bloqueia a conta apos 20 falhas dentro da janela de 15 minutos", async () => {
    await failTimes(MAX_FAILED_ATTEMPTS);

    // Mesmo com a senha CORRETA agora, a conta deve estar bloqueada.
    await expect(login("correct-password")).rejects.toBeInstanceOf(InvalidCredentialsError);
  });

  it("conta bloqueada responde igual a senha errada e a e-mail inexistente (sem oraculo nem enumeracao)", async () => {
    await failTimes(MAX_FAILED_ATTEMPTS);

    const failure = (attempt: Promise<unknown>) => attempt.then(() => new Error("login deveria ter falhado"), (e: Error) => e);
    const errors = await Promise.all([
      failure(login("correct-password")),
      failure(login("wrong-password")),
      failure(login("qualquer-coisa", "nao-existe@eqrlog.com")),
    ]);
    for (const err of errors) expect(err).toBeInstanceOf(InvalidCredentialsError);
    expect(new Set(errors.map((e) => e.message)).size).toBe(1);
  });

  it("falhas espalhadas no tempo nao bloqueiam a conta (um IP so nao consegue travar a vitima)", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T10:00:00Z"));
    await failTimes(MAX_FAILED_ATTEMPTS - 1);

    vi.setSystemTime(new Date("2026-09-28T10:16:00Z")); // janela anterior expirou
    await failTimes(MAX_FAILED_ATTEMPTS - 1);

    await expect(login("correct-password")).resolves.toMatchObject({ accessToken: "access:user-1" });
  });

  it("tentativas durante o bloqueio nao estendem o bloqueio, e ele expira com a conta zerada", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-28T10:00:00Z"));
    await failTimes(MAX_FAILED_ATTEMPTS);

    vi.setSystemTime(new Date("2026-09-28T10:10:00Z"));
    await failTimes(5); // atacante insistindo durante o bloqueio

    vi.setSystemTime(new Date("2026-09-28T10:15:01Z"));
    // um erro logo apos o fim do bloqueio nao pode bloquear de novo
    await expect(login("wrong-password")).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(login("correct-password")).resolves.toMatchObject({ accessToken: "access:user-1" });
  });

  it("so revela conta desativada para quem acertou a senha", async () => {
    const now = new Date();
    userRepository.seed(
      User.create({
        id: "user-2",
        name: "Ex-funcionario",
        email: Email.create("inativo@eqrlog.com"),
        passwordHash: await hasher.hash("correct-password"),
        role: "USER",
        isActive: false,
        createdAt: now,
        updatedAt: now,
      }),
    );

    await expect(login("wrong-password", "inativo@eqrlog.com")).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(login("correct-password", "inativo@eqrlog.com")).rejects.toBeInstanceOf(AccountInactiveError);
  });
});

describe("RefreshTokenUseCase", () => {
  let userRepository: InMemoryUserRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let hasher: FakeHasher;
  let tokenService: FakeTokenService;
  let refreshUseCase: RefreshTokenUseCase;
  let refreshToken: string;

  beforeEach(async () => {
    userRepository = new InMemoryUserRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    hasher = new FakeHasher();
    tokenService = new FakeTokenService();
    const ttl = 7 * 24 * 60 * 60 * 1000;
    refreshUseCase = new RefreshTokenUseCase(userRepository, refreshTokenRepository, tokenService, ttl);

    const now = new Date();
    userRepository.seed(
      User.create({
        id: "user-1",
        name: "Motorista Teste",
        email: Email.create("driver@eqrlog.com"),
        passwordHash: await hasher.hash("correct-password"),
        role: "USER",
        isActive: true,
        createdAt: now,
        updatedAt: now,
      }),
    );
    const loginUseCase = new LoginUseCase(userRepository, refreshTokenRepository, hasher, tokenService, ttl);
    refreshToken = (await loginUseCase.execute({ email: "driver@eqrlog.com", password: "correct-password", ip: null, userAgent: null })).refreshToken;
  });

  const refresh = (token: string) => refreshUseCase.execute({ refreshToken: token, ip: "127.0.0.1", userAgent: "vitest" });

  it("com o mesmo token enviado duas vezes AO MESMO TEMPO, so uma requisicao ganha tokens novos", async () => {
    const results = await Promise.allSettled([refresh(refreshToken), refresh(refreshToken)]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(rejected[0]!.reason).toBeInstanceOf(InvalidRefreshTokenError);
  });

  it("reapresentar um token ja rotacionado revoga todas as sessoes do usuario", async () => {
    const { refreshToken: rotated } = await refresh(refreshToken);

    await expect(refresh(refreshToken)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
    // o token legitimo mais novo tambem caiu junto (revogacao total por suspeita de roubo)
    await expect(refresh(rotated)).rejects.toBeInstanceOf(InvalidRefreshTokenError);
  });
});
