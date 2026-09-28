export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenHash: string | null;
  createdByIp: string | null;
  userAgent: string | null;
  createdAt: Date;
}

export interface IRefreshTokenRepository {
  create(data: Omit<RefreshTokenRecord, "id" | "createdAt" | "revokedAt" | "replacedByTokenHash">): Promise<RefreshTokenRecord>;
  findByTokenHash(tokenHash: string): Promise<RefreshTokenRecord | null>;
  /**
   * Revoga o token SE ele ainda estiver ativo, numa operacao atomica no banco.
   * Retorna true so para quem de fato revogou — com duas chamadas concorrentes
   * para o mesmo token, exatamente uma recebe true. Token inexistente ou ja
   * revogado retorna false (nunca lanca).
   */
  revoke(tokenHash: string, replacedByTokenHash?: string): Promise<boolean>;
  /** Revoga TODAS as sessoes de um usuario — usado ao detectar reuso de refresh token (indicio de roubo). */
  revokeAllForUser(userId: string): Promise<void>;
}
