import rateLimit from "express-rate-limit";
import { Request, Response } from "express";
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";

function tooManyRequestsHandler(req: Request, res: Response) {
  logger.audit("rate_limit.exceeded", { ip: req.ip, path: req.path });
  res.status(429).json({
    error: { code: "TOO_MANY_REQUESTS", message: "Muitas tentativas. Tente novamente mais tarde.", requestId: req.requestId },
  });
}

/** Limite global, aplicado a toda a API — contem abuso genérico/scraping. */
export const globalRateLimiter = rateLimit({
  windowMs: env.GLOBAL_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.GLOBAL_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooManyRequestsHandler,
});

/**
 * Limite agressivo especifico para rotas de autenticacao (login/refresh),
 * o alvo mais comum de ataques de forca bruta e credential stuffing.
 * Combinado com o bloqueio de conta (User.registerFailedLogin), forma
 * duas camadas independentes de defesa.
 */
export const authRateLimiter = rateLimit({
  windowMs: env.LOGIN_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.LOGIN_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: tooManyRequestsHandler,
});

/**
 * Limite proprio para /register — deliberadamente mais generoso que o de
 * login. O de login existe pra travar tentativa de adivinhar senha contra
 * UMA conta; register nao tem "senha pra adivinhar", entao o risco ali e
 * abuso automatizado (bots criando conta em massa), nao brute force. Usar
 * o MESMO limiter do login aqui derrubaria uma onda real de cadastro vinda
 * de trás de um IP compartilhado (rede corporativa, campus, CGNAT de
 * operadora) — exatamente o cenario de "1000 usuarios entrando de uma vez".
 */
export const registerRateLimiter = rateLimit({
  windowMs: env.REGISTER_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.REGISTER_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooManyRequestsHandler,
});

/**
 * Formulario de contato do site: publico, sem login, e grava no banco —
 * alvo natural de spam. Poucas mensagens por IP por hora (uma pessoa de
 * verdade manda uma ou duas).
 */
export const contactRateLimiter = rateLimit({
  windowMs: env.CONTACT_RATE_LIMIT_WINDOW_MINUTES * 60_000,
  limit: env.CONTACT_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooManyRequestsHandler,
});
