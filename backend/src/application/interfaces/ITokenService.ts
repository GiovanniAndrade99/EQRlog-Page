import { Role } from "@domain/entities/User";

export interface AccessTokenPayload {
  sub: string; // userId
  role: Role;
  email: string;
}

export interface ITokenService {
  signAccessToken(payload: AccessTokenPayload): string;
  verifyAccessToken(token: string): AccessTokenPayload;

  /** Refresh token opaco assinado — o valor bruto so existe em memoria/no cookie do cliente. */
  generateRefreshTokenValue(): string;
  hashRefreshToken(rawToken: string): string;
}
