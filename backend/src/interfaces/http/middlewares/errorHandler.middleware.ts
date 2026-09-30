import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "@shared/errors/AppError";
import { logger } from "@shared/logging/logger";
import { env } from "@shared/config/env";

interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    requestId: string;
    details?: unknown;
  };
}

/**
 * Handler central de erros. Todo erro da aplicacao passa por aqui — e o
 * UNICO lugar que decide o que o cliente recebe. Erros "esperados"
 * (AppError) viram uma resposta clara; qualquer outro erro vira 500
 * generico, com o detalhe real preservado SOMENTE no log (nunca no corpo
 * HTTP), sempre carimbado com o requestId para correlacionar log <-> ticket
 * de suporte <-> relato do usuario.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandlerMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = req.requestId;

  // Erros do express.json() (body-parser): JSON malformado ou corpo acima do
  // limite de 1mb sao culpa do cliente — sem isso caiam no 500 generico
  // abaixo e poluiam o log/alerta como se fossem falha do servidor.
  const bodyErrorType = (err as { type?: string } | null)?.type;
  if (bodyErrorType === "entity.parse.failed" || bodyErrorType === "entity.too.large") {
    const tooLarge = bodyErrorType === "entity.too.large";
    const body: ErrorResponseBody = {
      error: {
        code: tooLarge ? "PAYLOAD_TOO_LARGE" : "INVALID_JSON",
        message: tooLarge ? "Corpo da requisicao excede o tamanho permitido" : "Corpo da requisicao nao e um JSON valido",
        requestId,
      },
    };
    logger.warn("http.body_parse_error", { requestId, type: bodyErrorType });
    res.status(tooLarge ? 413 : 400).json(body);
    return;
  }

  if (err instanceof ZodError) {
    const body: ErrorResponseBody = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Dados invalidos na requisicao",
        requestId,
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    };
    logger.warn("http.validation_error", { requestId, issues: body.error.details });
    res.status(400).json(body);
    return;
  }

  if (err instanceof AppError) {
    const body: ErrorResponseBody = {
      error: { code: err.code, message: err.message, requestId, ...(err.details ? { details: err.details } : {}) },
    };
    const logLevel = err.statusCode >= 500 ? "error" : "warn";
    logger[logLevel]("http.app_error", { requestId, code: err.code, statusCode: err.statusCode, message: err.message });
    res.status(err.statusCode).json(body);
    return;
  }

  // Erro inesperado (bug, falha de infraestrutura, etc). Nunca vaza stack/mensagem interna ao cliente.
  const error = err instanceof Error ? err : new Error("Unknown error");
  logger.error("http.unhandled_error", {
    requestId,
    message: error.message,
    stack: env.isProduction ? undefined : error.stack,
  });

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Ocorreu um erro inesperado. Nossa equipe foi notificada.",
      requestId,
    },
  } satisfies ErrorResponseBody);
}

/** Handler para rotas nao encontradas (404 "puro", antes de qualquer controller). */
export function notFoundMiddleware(req: Request, res: Response): void {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: `Rota ${req.method} ${req.path} nao existe`, requestId: req.requestId },
  });
}
