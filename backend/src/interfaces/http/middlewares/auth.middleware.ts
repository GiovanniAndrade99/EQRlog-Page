import { NextFunction, Request, Response } from "express";
import { ITokenService } from "@application/interfaces/ITokenService";
import { UnauthorizedError, ForbiddenError } from "@shared/errors/AppError";
import { Role } from "@domain/entities/User";
import { requestContext } from "@shared/logging/requestContext";
import { logger } from "@shared/logging/logger";
import { authFailuresTotal } from "@infrastructure/metrics/metrics";

const BEARER_PREFIX = "Bearer ";

/** Exige um access token JWT valido no header Authorization. Preenche req.user. */
export function makeAuthMiddleware(tokenService: ITokenService) {
  return function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const header = req.header("authorization");
    if (!header || !header.startsWith(BEARER_PREFIX)) {
      authFailuresTotal.inc({ reason: "missing_token" });
      return next(new UnauthorizedError("Autenticacao necessaria"));
    }

    const token = header.slice(BEARER_PREFIX.length).trim();
    try {
      const payload = tokenService.verifyAccessToken(token);
      req.user = { id: payload.sub, role: payload.role, email: payload.email };
      requestContext.setUserId(payload.sub);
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
