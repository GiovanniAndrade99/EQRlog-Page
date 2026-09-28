import { IRefreshTokenRepository } from "@domain/repositories/IRefreshTokenRepository";
import { ITokenService } from "@application/interfaces/ITokenService";
import { logger } from "@shared/logging/logger";

export interface LogoutInput {
  refreshToken: string | undefined;
  userId?: string;
}

export class LogoutUseCase {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly tokenService: ITokenService,
  ) {}

  async execute(input: LogoutInput): Promise<void> {
    if (!input.refreshToken) return;
    const tokenHash = this.tokenService.hashRefreshToken(input.refreshToken);
    await this.refreshTokenRepository.revoke(tokenHash);
    logger.audit("logout.success", { userId: input.userId });
  }
}
