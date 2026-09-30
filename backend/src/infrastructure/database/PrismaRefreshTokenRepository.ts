import { PrismaClient } from "@prisma/client";
import { IRefreshTokenRepository, RefreshTokenRecord } from "@domain/repositories/IRefreshTokenRepository";

export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: Omit<RefreshTokenRecord, "id" | "createdAt" | "revokedAt" | "replacedByTokenHash">): Promise<RefreshTokenRecord> {
    return this.prisma.refreshToken.create({ data });
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
    return this.prisma.refreshToken.findUnique({ where: { tokenHash } });
  }

  async revoke(tokenHash: string, replacedByTokenHash?: string): Promise<boolean> {
    // updateMany com revokedAt: null vira um unico UPDATE ... WHERE no Postgres:
    // o banco garante que so uma requisicao concorrente altera a linha.
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date(), replacedByTokenHash: replacedByTokenHash ?? null },
    });
    return count === 1;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async deleteExpiredBefore(cutoff: Date): Promise<number> {
    const { count } = await this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: cutoff } } });
    return count;
  }
}
