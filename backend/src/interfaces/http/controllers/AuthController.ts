import { Request, Response } from "express";
import { RegisterUserUseCase } from "@application/use-cases/auth/RegisterUserUseCase";
import { LoginUseCase } from "@application/use-cases/auth/LoginUseCase";
import { RefreshTokenUseCase } from "@application/use-cases/auth/RefreshTokenUseCase";
import { LogoutUseCase } from "@application/use-cases/auth/LogoutUseCase";
import { GetCurrentUserUseCase } from "@application/use-cases/auth/GetCurrentUserUseCase";
import { UnauthorizedError } from "@shared/errors/AppError";
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";
import { RegisterInput, LoginInput } from "@interfaces/http/validators/auth.schema";
import { InvalidRefreshTokenError } from "@domain/errors/DomainErrors";

const REFRESH_COOKIE_PATH = "/api/v1/auth";

export class AuthController {
  constructor(
    private readonly registerUseCase: RegisterUserUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshUseCase: RefreshTokenUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly getCurrentUserUseCase: GetCurrentUserUseCase,
  ) {}

  private setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
    res.cookie(env.REFRESH_COOKIE_NAME, token, {
      httpOnly: true, // inacessivel via JavaScript no browser (mitiga roubo via XSS)
      secure: env.isProduction, // so trafega em HTTPS em producao
      sameSite: env.COOKIE_SAME_SITE,
      domain: env.COOKIE_DOMAIN || undefined,
      path: REFRESH_COOKIE_PATH, // cookie so e enviado para rotas de auth, nao para toda a API
      expires: expiresAt,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(env.REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: env.COOKIE_SAME_SITE,
      domain: env.COOKIE_DOMAIN || undefined,
      path: REFRESH_COOKIE_PATH,
    });
  }

  register = async (req: Request, res: Response): Promise<void> => {
    const input = req.body as RegisterInput;

    // Honeypot: campo que nenhuma pessoa preenche (fica escondido no form
    // real), so bot preenche. Responde como se tivesse dado certo — sem
    // criar nada — pra nao dar dica ao bot de que foi barrado aqui.
    if (input.website) {
      logger.audit("register.honeypot_triggered", { ip: req.ip });
      res.status(201).json({ data: null, requestId: req.requestId });
      return;
    }

    // Cadastro publico nunca cria ADMIN/MANAGER — apenas USER.
    // Promocao de papel e uma acao administrativa separada (fora deste endpoint).
    const user = await this.registerUseCase.execute({ ...input, role: "USER" });
    res.status(201).json({ data: user, requestId: req.requestId });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const input = req.body as LoginInput;
    const result = await this.loginUseCase.execute({
      email: input.email,
      password: input.password,
      ip: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });

    this.setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
    res.status(200).json({
      data: { user: result.user, accessToken: result.accessToken },
      requestId: req.requestId,
    });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const token = req.cookies?.[env.REFRESH_COOKIE_NAME] as string | undefined;
    if (!token) throw new InvalidRefreshTokenError();
    const result = await this.refreshUseCase.execute({
      refreshToken: token,
      ip: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });

    this.setRefreshCookie(res, result.refreshToken, result.refreshTokenExpiresAt);
    res.status(200).json({ data: { accessToken: result.accessToken }, requestId: req.requestId });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const token = req.cookies?.[env.REFRESH_COOKIE_NAME];
    await this.logoutUseCase.execute({ refreshToken: token, userId: req.user?.id });
    this.clearRefreshCookie(res);
    res.status(204).send();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw new UnauthorizedError();
    const user = await this.getCurrentUserUseCase.execute(req.user.id);
    res.status(200).json({ data: user, requestId: req.requestId });
  };
}
