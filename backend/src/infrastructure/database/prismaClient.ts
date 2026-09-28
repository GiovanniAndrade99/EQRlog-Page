import { PrismaClient } from "@prisma/client";
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";

/**
 * Instancia unica do Prisma Client para todo o processo (evita esgotar
 * o pool de conexoes do Postgres com multiplas instancias).
 */
export const prisma = new PrismaClient({
  log: env.isDevelopment
    ? [
        { emit: "event", level: "warn" },
        { emit: "event", level: "error" },
      ]
    : [{ emit: "event", level: "error" }],
});

prisma.$on("warn" as never, (e: unknown) => logger.warn("prisma.warn", { detail: e }));
prisma.$on("error" as never, (e: unknown) => logger.error("prisma.error", { detail: e }));

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  logger.info("database.connected");
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
  logger.info("database.disconnected");
}
