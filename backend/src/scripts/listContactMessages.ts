/**
 * Le as mensagens dos formularios do site (decifradas) e imprime no terminal.
 * Os dados so existem em texto puro aqui, na memoria deste processo.
 *
 *   dev:    npm run contact:list            (ultimas 50)
 *           npm run contact:list -- 200     (ultimas 200)
 *   Docker: node dist/scripts/listContactMessages.js
 */
import { env } from "@shared/config/env";
import { prisma } from "@infrastructure/database/prismaClient";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";
import { PrismaContactMessageRepository } from "@infrastructure/database/PrismaContactMessageRepository";

const LABELS = { PARTNERSHIP: "Parceria/investimento", QUESTION: "Duvida", CAREER: "Candidatura", QUOTE: "Cotacao de frete" } as const;

async function main(): Promise<void> {
  const limit = Math.min(Math.max(Number(process.argv[2]) || 50, 1), 1000);
  const repository = new PrismaContactMessageRepository(prisma, new FieldEncryption(env.DATA_ENCRYPTION_KEY, env.BLIND_INDEX_KEY));
  const messages = await repository.list(limit);
  if (!messages.length) console.log("Nenhuma mensagem.");
  for (const m of messages) {
    console.log(`\n=== ${m.createdAt.toLocaleString("pt-BR")} | ${LABELS[m.kind]} | ${m.id}`);
    console.log(`De: ${m.name} <${m.email}>`);
    for (const [key, value] of Object.entries(m.extra ?? {})) console.log(`${key}: ${value}`);
    console.log(`\n${m.message}`);
  }
  console.log(`\n${messages.length} mensagem(ns).`);
}

main()
  .catch((err) => {
    console.error("Falha ao listar:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
