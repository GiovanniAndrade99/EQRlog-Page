import { NextFunction, Request, Response } from "express";
import { ITokenService } from "@application/interfaces/ITokenService";
import { IUserRepository } from "@domain/repositories/IUserRepository";
import { UnauthorizedError, ForbiddenError } from "@shared/errors/AppError";
import { Role } from "@domain/entities/User";
import { requestContext } from "@shared/logging/requestContext";
import { logger } from "@shared/logging/logger";
import { authFailuresTotal } from "@infrastructure/metrics/metrics";

const BEARER_PREFIX = "Bearer ";

/**
 * Exige um access token JWT valido no header Authorization. Preenche req.user.
 *
 * O JWT so prova QUEM e o usuario — papel e status vem do banco a cada
 * requisicao. Confiar no `role` do token deixava uma conta desativada, ou um
 * gestor rebaixado, operando (inclusive aprovando despesas) ate o token
 * expirar. Custa uma busca por chave primaria por requisicao autenticada.
 *
 * Bloqueio temporario por senha errada (lockedUntil) NAO derruba a sessao
 * aqui de proposito: senao um atacante errando a senha da vitima 20 vezes
 * expulsaria a vitima logada.
 */
export function makeAuthMiddleware(tokenService: ITokenService, userRepository: IUserRepository) {
  return async function authMiddleware(req: Request, _res: Response, next: NextFunction): Promise<void> {
    const header = req.header("authorization");
    if (!header || !header.startsWith(BEARER_PREFIX)) {
      authFailuresTotal.inc({ reason: "missing_token" });
      return next(new UnauthorizedError("Autenticacao necessaria"));
    }

    const token = header.slice(BEARER_PREFIX.length).trim();
    try {
      const payload = tokenService.verifyAccessToken(token);
      const user = await userRepository.findById(payload.sub);
      if (!user || !user.isActive) {
        authFailuresTotal.inc({ reason: user ? "inactive_user" : "unknown_user" });
        logger.audit("auth.stale_token_rejected", { userId: payload.sub, reason: user ? "inactive" : "not_found" });
        return next(new UnauthorizedError("Sessao invalida"));
      }
      req.user = { id: user.id, role: user.role, email: user.email.toString() };
      requestContext.setUserId(user.id);
      next();
    } catch (err) {
      authFailuresTotal.inc({ reason: "invalid_token" });
      next(err);
    }
  };
}

/** Exige que o usuario autenticado tenha um dos papeis informados (RBAC). */
export function requireRole(...roles: Role[]) {
  return function rbacMiddleware(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) {
      logger.audit("rbac.denied", { userId: req.user.id, requiredRoles: roles, actualRole: req.user.role });
      return next(new ForbiddenError());
    }
    next();
  };
}
