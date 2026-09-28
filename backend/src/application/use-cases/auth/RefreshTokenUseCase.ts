import { IUserRepository } from "@domain/repositories/IUserRepository";
import { IRefreshTokenRepository } from "@domain/repositories/IRefreshTokenRepository";
import { ITokenService } from "@application/interfaces/ITokenService";
import { InvalidRefreshTokenError } from "@domain/errors/DomainErrors";
import { logger } from "@shared/logging/logger";

export interface RefreshTokenInput {
  refreshToken: string;
  ip: string | null;
  userAgent: string | null;
}

export interface RefreshTokenOutput {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export class RefreshTokenUseCase {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenService: ITokenService,
    private readonly refreshTokenTtlMs: number,
  ) {}

  async execute(input: RefreshTokenInput): Promise<RefreshTokenOutput> {
    const tokenHash = this.tokenService.hashRefreshToken(input.refreshToken);
    const record = await this.refreshTokenRepository.findByTokenHash(tokenHash);

    if (!record) {
      logger.audit("refresh.failed", { reason: "not_found", ip: input.ip });
      throw new InvalidRefreshTokenError();
    }

    if (record.revokedAt) {
      // TOKEN JA REVOGADO sendo reapresentado = forte indicio de roubo/replay.
      // Resposta: revoga TODAS as sessoes do usuario por precaucao.
      await this.refreshTokenRepository.revokeAllForUser(record.userId);
      logger.audit("refresh.reuse_detected", { userId: record.userId, ip: input.ip, userAgent: input.userAgent });
      throw new InvalidRefreshTokenError();
    }

    if (record.expiresAt.getTime() < Date.now()) {
      logger.audit("refresh.failed", { reason: "expired", userId: record.userId, ip: input.ip });
      throw new InvalidRefreshTokenError();
    }

    const user = await this.userRepository.findById(record.userId);
    if (!user) {
      logger.audit("refresh.failed", { reason: "user_missing", userId: record.userId });
      throw new InvalidRefreshTokenError();
    }
    user.assertCanAuthenticate();

    // Rotacao: revoga o token atual e emite um novo par de tokens.
    const newRefreshValue = this.tokenService.generateRefreshTokenValue();
    const newRefreshHash = this.tokenService.hashRefreshToken(newRefreshValue);
    const expiresAt = new Date(Date.now() + this.refreshTokenTtlMs);

    // A checagem de revokedAt la em cima nao basta: duas requisicoes com o
    // mesmo token podem passar por ela ao mesmo tempo. A revogacao atomica
    // decide quem "ganha" — so ela emite o novo par de tokens.
    const rotated = await this.refreshTokenRepository.revoke(tokenHash, newRefreshHash);
    if (!rotated) {
      logger.audit("refresh.concurrent_use", { userId: record.userId, ip: input.ip, userAgent: input.userAgent });
      throw new InvalidRefreshTokenError();
    }

    await this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash: newRefreshHash,
      expiresAt,
      createdByIp: input.ip,
      userAgent: input.userAgent,
    });

    const accessToken = this.tokenService.signAccessToken({ sub: user.id, role: user.role, email: user.email.toString() });

    logger.audit("refresh.success", { userId: user.id, ip: input.ip });

    return { accessToken, refreshToken: newRefreshValue, refreshTokenExpiresAt: expiresAt };
  }
}
