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
  revoke(tokenHash: string, replacedByTokenHash?: string): Promise<void>;
  /** Revoga TODAS as sessoes de um usuario — usado ao detectar reuso de refresh token (indicio de roubo). */
  revokeAllForUser(userId: string): Promise<void>;
}
