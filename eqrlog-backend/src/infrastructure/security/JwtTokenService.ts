import jwt from "jsonwebtoken";
import { randomBytes, createHash } from "node:crypto";
import { AccessTokenPayload, ITokenService } from "@application/interfaces/ITokenService";
import { UnauthorizedError } from "@shared/errors/AppError";

export interface JwtTokenServiceConfig {
  accessSecret: string;
  accessExpiresIn: string;
  issuer: string;
  audience: string;
}

export class JwtTokenService implements ITokenService {
  constructor(private readonly config: JwtTokenServiceConfig) {}

  signAccessToken(payload: AccessTokenPayload): string {
    return jwt.sign(payload, this.config.accessSecret, {
      expiresIn: this.config.accessExpiresIn,
      issuer: this.config.issuer,
      audience: this.config.audience,
      // algoritmo explicito: nunca confiar no header do token para decidir o algoritmo
      algorithm: "HS256",
    } as jwt.SignOptions);
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      const decoded = jwt.verify(token, this.config.accessSecret, {
        issuer: this.config.issuer,
        audience: this.config.audience,
        algorithms: ["HS256"],
      });
      if (typeof decoded === "string" || !decoded.sub) {
        throw new UnauthorizedError();
      }
      return { sub: decoded.sub as string, role: decoded.role, email: decoded.email };
    } catch {
      throw new UnauthorizedError("Token de acesso invalido ou expirado");
    }
  }

  generateRefreshTokenValue(): string {
    // 256 bits de entropia, opaco (nao e JWT) — nao carrega dados, so identifica a sessao.
    return randomBytes(32).toString("hex");
  }

  hashRefreshToken(rawToken: string): string {
    return createHash("sha256").update(rawToken).digest("hex");
  }
}
