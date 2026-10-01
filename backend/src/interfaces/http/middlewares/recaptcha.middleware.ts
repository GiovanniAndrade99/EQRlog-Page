import { NextFunction, Request, Response } from "express";
import { env } from "@shared/config/env";
import { ForbiddenError, ServiceUnavailableError } from "@shared/errors/AppError";
import { logger } from "@shared/logging/logger";

type SiteVerifyResponse = {
  success: boolean;
  score?: number;
  action?: string;
  hostname?: string;
};

export function recaptchaMiddleware(action: "login" | "register" | "contact") {
  return async function verifyRecaptcha(req: Request, _res: Response, next: NextFunction): Promise<void> {
    if (!env.RECAPTCHA_SECRET_KEY) {
      next();
      return;
    }

    const token = req.body?.captchaToken;
    if (typeof token !== "string" || !token.trim()) {
      logger.audit("recaptcha.rejected", { action, ip: req.ip, reason: "missing_token" });
      next(new ForbiddenError("Falha na verificacao de seguranca"));
      return;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const body = new URLSearchParams({ secret: env.RECAPTCHA_SECRET_KEY, response: token });
      const response = await fetch("https://www.google.com/recaptcha/api/siteverify", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body,
        signal: controller.signal,
      });

      if (!response.ok) throw new Error("reCAPTCHA provider returned an error");
      const result = (await response.json()) as SiteVerifyResponse;
      const valid = result.success
        && result.action === action
        && typeof result.score === "number"
        && result.score >= env.RECAPTCHA_MIN_SCORE
        && typeof result.hostname === "string"
        && env.recaptchaAllowedHostnames.includes(result.hostname.toLowerCase());

      if (!valid) {
        logger.audit("recaptcha.rejected", { action, ip: req.ip, reason: "verification_failed" });
        next(new ForbiddenError("Falha na verificacao de seguranca"));
        return;
      }

      next();
    } catch {
      logger.warn("recaptcha.provider_unavailable", { action, requestId: req.requestId });
      next(new ServiceUnavailableError("Verificacao de seguranca temporariamente indisponivel"));
    } finally {
      clearTimeout(timeout);
    }
  };
}