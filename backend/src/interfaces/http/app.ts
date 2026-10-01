import express, { Express } from "express";
import helmet from "helmet";
import cors from "cors";
import hpp from "hpp";
import cookieParser from "cookie-parser";
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";
import { Container } from "@shared/container";
import { requestIdMiddleware } from "@interfaces/http/middlewares/requestId.middleware";
import { httpLoggerMiddleware } from "@interfaces/http/middlewares/httpLogger.middleware";
import { metricsMiddleware } from "@interfaces/http/middlewares/metrics.middleware";
import { globalRateLimiter } from "@interfaces/http/middlewares/rateLimiter.middleware";
import { requestFirewallMiddleware } from "@interfaces/http/middlewares/requestFirewall.middleware";
import { errorHandlerMiddleware, notFoundMiddleware } from "@interfaces/http/middlewares/errorHandler.middleware";
import { buildRouter } from "@interfaces/http/routes";

export function createApp(container: Container): Express {
  const app = express();

  // Numero de "hops" de proxy confiaveis para que req.ip / X-Forwarded-For
  // sejam interpretados corretamente atras de um load balancer/reverse proxy
  // (essencial para o rate limiter e para logs de auditoria funcionarem certo).
  app.set("trust proxy", env.trustProxyHops);
  app.disable("x-powered-by");

  // --- requestId + logging: PRIMEIRO de tudo, para que absolutamente
  // qualquer coisa que aconteça depois (incluindo erros de outros
  // middlewares) ja tenha requestId disponivel. ---
  app.use(requestIdMiddleware);
  app.use(httpLoggerMiddleware);
  app.use(metricsMiddleware);

  // --- seguranca de camada HTTP ---
  app.use(
    helmet({
      // HSTS explicito (o padrao do helmet ja liga isso, mas deixamos o valor
      // visivel e intencional em vez de depender do default implicito):
      // forca o navegador a so falar com este dominio via HTTPS por 1 ano,
      // incluindo subdominios, uma vez que ele visitou por HTTPS alguma vez.
      hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        // requests sem "Origin" (curl, health checks, server-to-server) sao permitidas;
        // requests de browser com Origin fora da allowlist sao bloqueadas.
        if (!origin || env.corsOrigins.includes(origin)) return callback(null, true);
        logger.warn("cors.blocked", { origin });
        return callback(new Error("Origem nao permitida por CORS"));
      },
      credentials: true, // necessario para o cookie httpOnly de refresh token
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-Requested-With"],
      exposedHeaders: ["X-Request-Id"],
    }),
  );
  app.use(globalRateLimiter);
  app.use(requestFirewallMiddleware);
  app.use(hpp()); // protege contra HTTP Parameter Pollution (?role=USER&role=ADMIN)
  app.use(express.json({ limit: "1mb" })); // limite evita payloads gigantes (DoS simples)
  app.use(cookieParser());

  // --- rotas ---
  const { api, health } = buildRouter(container);
  app.use("/health", health);
  app.use("/api/v1", api);

  // --- 404 e erro central: SEMPRE por ultimo ---
  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
}
