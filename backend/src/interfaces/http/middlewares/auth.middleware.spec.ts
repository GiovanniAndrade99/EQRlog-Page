import { describe, expect, it, vi } from "vitest";
import { Request, Response } from "express";
import { makeAuthMiddleware } from "@interfaces/http/middlewares/auth.middleware";
import { ITokenService } from "@application/interfaces/ITokenService";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { Role, User } from "@domain/entities/User";
import { Email } from "@domain/value-objects/Email";
import { UnauthorizedError } from "@shared/errors/AppError";

/**
 * O token diz role=MANAGER (emitido antes da mudanca); o banco e quem manda.
 * Regressao do achado do pentest: conta desativada e gestor rebaixado
 * continuavam operando com o token antigo ate ele expirar.
 */
function setup(dbUser: { role: Role; isActive: boolean } | null) {
  const tokenService = {
    verifyAccessToken: () => ({ sub: "user-1", role: "MANAGER", email: "gestor@eqrlog.com" }),
  } as unknown as ITokenService;
  const now = new Date();
  const user = dbUser
    ? User.create({
        id: "user-1",
        name: "Gestor",
        email: Email.create("gestor@eqrlog.com"),
        passwordHash: "hash",
        role: dbUser.role,
        isActive: dbUser.isActive,
        createdAt: now,
        updatedAt: now,
      })
    : null;
  const userRepository = { findById: vi.fn(async () => user) } as unknown as IUserRepository;
  const middleware = makeAuthMiddleware(tokenService, userRepository);
  const req = { header: () => "Bearer qualquer-token" } as unknown as Request;
  const next = vi.fn();
  return { middleware, req, next };
}

describe("authMiddleware revalida o usuario no banco", () => {
  it("usa o papel ATUAL do banco, nao o do token (gestor rebaixado vira USER)", async () => {
    const { middleware, req, next } = setup({ role: "USER", isActive: true });
    await middleware(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.user?.role).toBe("USER");
  });

  it("rejeita token de conta desativada", async () => {
    const { middleware, req, next } = setup({ role: "MANAGER", isActive: false });
    await middleware(req, {} as Response, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    expect(req.user).toBeUndefined();
  });

  it("rejeita token de usuario que nao existe mais", async () => {
    const { middleware, req, next } = setup(null);
    await middleware(req, {} as Response, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });
});
