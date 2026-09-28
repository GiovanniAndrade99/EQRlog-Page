import { Email } from "@domain/value-objects/Email";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { IRefreshTokenRepository } from "@domain/repositories/IRefreshTokenRepository";
import { IHasher } from "@application/interfaces/IHasher";
import { ITokenService } from "@application/interfaces/ITokenService";
import { InvalidCredentialsError } from "@domain/errors/DomainErrors";
import { logger } from "@shared/logging/logger";
import { User } from "@domain/entities/User";

export interface LoginInput {
  email: string;
  password: string;
  ip: string | null;
  userAgent: string | null;
}

export interface LoginOutput {
  user: ReturnType<User["toPublic"]>;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

/** Hash bcrypt "morto" usado para manter tempo de resposta constante quando o e-mail nao existe. */
const DUMMY_HASH = "$2b$12$Cwm2Sst4jNhWMwzT5N2Uw.Z9m3nS0v3nQpX3F8m7T7cQeVYbE7C1a";

export class LoginUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly hasher: IHasher,
    private readonly tokenService: ITokenService,
    private readonly refreshTokenTtlMs: number,
  ) {}

  async execute(input: LoginInput): Promise<LoginOutput> {
    let email: Email;
    try {
      email = Email.create(input.email);
    } catch {
      // formato invalido de e-mail tambem retorna erro generico de credenciais
      await this.hasher.compare(input.password, DUMMY_HASH);
      throw new InvalidCredentialsError();
    }

    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      // Executa um compare "no vazio" para que o tempo de resposta seja
      // parecido com o caso de usuario existente (mitiga timing attack
      // usado para descobrir quais e-mails estao cadastrados).
      await this.hasher.compare(input.password, DUMMY_HASH);
      logger.audit("login.failed", { reason: "user_not_found", email: email.toString(), ip: input.ip });
      throw new InvalidCredentialsError();
    }

    // A senha e SEMPRE conferida (mesmo com a conta bloqueada), pra o tempo de
    // resposta nao denunciar o estado da conta.
    const passwordMatches = await this.hasher.compare(input.password, user.passwordHash);

    // Conta bloqueada responde EXATAMENTE como senha errada — com ou sem a
    // senha certa. Uma mensagem "conta bloqueada" confirmaria que o e-mail
    // existe; e mostra-la so pra senha certa viraria um oraculo pro atacante
    // saber que acertou. Tentativas durante o bloqueio nao contam como falha
    // (senao o atacante estenderia o bloqueio indefinidamente).
    if (user.isLocked()) {
      logger.audit("login.failed", { reason: "account_locked", userId: user.id, ip: input.ip });
      throw new InvalidCredentialsError();
    }

    if (!passwordMatches) {
      user.registerFailedLogin();
      await this.userRepository.update(user);
      logger.audit("login.failed", { reason: "bad_password", userId: user.id, ip: input.ip, failedAttempts: user.failedLoginAttempts, locked: user.isLocked() });
      throw new InvalidCredentialsError();
    }

    // So chega aqui quem acertou a senha: dizer "conta desativada" nao ajuda
    // quem esta tentando descobrir quais e-mails existem.
    user.assertCanAuthenticate();

    user.registerSuccessfulLogin();
    await this.userRepository.update(user);

    const accessToken = this.tokenService.signAccessToken({ sub: user.id, role: user.role, email: user.email.toString() });
    const refreshTokenValue = this.tokenService.generateRefreshTokenValue();
    const refreshTokenHash = this.tokenService.hashRefreshToken(refreshTokenValue);
    const expiresAt = new Date(Date.now() + this.refreshTokenTtlMs);

    await this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash: refreshTokenHash,
      expiresAt,
      createdByIp: input.ip,
      userAgent: input.userAgent,
    });

    logger.audit("login.success", { userId: user.id, ip: input.ip });

    return { user: user.toPublic(), accessToken, refreshToken: refreshTokenValue, refreshTokenExpiresAt: expiresAt };
  }
}
