import { describe, expect, it, vi } from "vitest";
import { PurgeExpiredSessionsUseCase } from "@application/use-cases/auth/PurgeExpiredSessionsUseCase";
import { IRefreshTokenRepository } from "@domain/repositories/IRefreshTokenRepository";

const NOW = new Date("2026-09-30T12:00:00.000Z");

function setup(retentionDays: number) {
  const deleteExpiredBefore = vi.fn(async () => 3);
  const repo = { deleteExpiredBefore } as unknown as IRefreshTokenRepository;
  return { useCase: new PurgeExpiredSessionsUseCase(repo, retentionDays, () => NOW), deleteExpiredBefore };
}

describe("PurgeExpiredSessionsUseCase", () => {
  it("apaga so o que expirou antes da janela de retencao", async () => {
    const { useCase, deleteExpiredBefore } = setup(7);
    const result = await useCase.execute();
    expect(deleteExpiredBefore).toHaveBeenCalledWith(new Date("2026-09-23T12:00:00.000Z"));
    expect(result.deleted).toBe(3);
  });

  it("retencao 0 apaga tudo que ja expirou", async () => {
    const { useCase, deleteExpiredBefore } = setup(0);
    await useCase.execute();
    expect(deleteExpiredBefore).toHaveBeenCalledWith(NOW);
  });
});
