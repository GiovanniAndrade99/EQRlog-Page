import { IRefreshTokenRepository } from "@domain/repositories/IRefreshTokenRepository";
import { logger } from "@shared/logging/logger";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Retencao de dados (LGPD — minimizacao): cada sessao guarda o IP e o
 * navegador de quem logou. Depois que ela expira, esse dado nao serve pra
 * mais nada; so fica uma janela curta (retentionDays) pra investigar um
 * incidente recente, e ai e apagado de vez.
 */
export class PurgeExpiredSessionsUseCase {
  constructor(
    private readonly refreshTokenRepository: IRefreshTokenRepository,
    private readonly retentionDays: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(): Promise<{ deleted: number; cutoff: Date }> {
    const cutoff = new Date(this.now().getTime() - this.retentionDays * DAY_MS);
    const deleted = await this.refreshTokenRepository.deleteExpiredBefore(cutoff);
    logger.audit("retention.sessions_purged", { deleted, cutoff: cutoff.toISOString(), retentionDays: this.retentionDays });
    return { deleted, cutoff };
  }
}
