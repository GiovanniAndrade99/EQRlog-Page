import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";
import { connectDatabase, disconnectDatabase } from "@infrastructure/database/prismaClient";
import { Container } from "@shared/container";
import { createApp } from "@interfaces/http/app";

async function main(): Promise<void> {
  await connectDatabase();

  const container = new Container();
  const app = createApp(container);

  const server = app.listen(env.PORT, () => {
    logger.info("server.started", { port: env.PORT, env: env.NODE_ENV });
  });

  // --- retencao de dados: apaga sessoes expiradas (IP/navegador) na
  // subida e a cada 6h. Idempotente, entao varias instancias rodando ao
  // mesmo tempo nao atrapalham. Falha aqui so vira log, nunca derruba a API. ---
  const runPurge = () =>
    container.purgeExpiredSessions.execute().catch((err) => {
      logger.error("retention.purge_failed", { message: err instanceof Error ? err.message : String(err) });
    });
  void runPurge();
  const purgeTimer = setInterval(runPurge, 6 * 60 * 60 * 1000);
  purgeTimer.unref();

  // --- desligamento gracioso: para de aceitar novas conexoes, deixa as
  // requisicoes em andamento terminarem, depois fecha o banco. Essencial
  // em deploys (Docker/Kubernetes mandam SIGTERM antes de matar o processo). ---
  let shuttingDown = false;
  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    clearInterval(purgeTimer);
    logger.info("server.shutting_down", { signal });

    server.close(async (err) => {
      if (err) {
        logger.error("server.shutdown_error", { message: err.message });
      }
      await disconnectDatabase();
      logger.info("server.shutdown_complete");
      process.exit(err ? 1 : 0);
    });

    // rede de seguranca: forca saida se algo travar o fechamento gracioso
    setTimeout(() => {
      logger.error("server.forced_shutdown");
      process.exit(1);
    }, 10_000).unref();
  }

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  process.on("unhandledRejection", (reason) => {
    logger.error("process.unhandled_rejection", { reason: reason instanceof Error ? reason.stack : String(reason) });
  });

  process.on("uncaughtException", (err) => {
    logger.error("process.uncaught_exception", { message: err.message, stack: err.stack });
    // erro nao tratado deixa o processo em estado desconhecido — melhor reiniciar
    // (o orquestrador/PM2/Docker deve ter uma politica de restart) do que seguir rodando.
    void shutdown("uncaughtException");
  });
}

main().catch((err) => {
  logger.error("server.startup_failed", { message: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
