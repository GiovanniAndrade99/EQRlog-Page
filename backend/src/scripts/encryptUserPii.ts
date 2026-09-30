/**
 * ETAPA 2 da criptografia de nome/e-mail (entre as migrations
 * 20260930120000_encrypt_user_pii_add_columns e
 * 20260930120100_encrypt_user_pii_drop_plaintext).
 *
 * Le as colunas antigas em texto puro, cifra e grava nas novas. Seguro de
 * rodar mais de uma vez: so toca linhas ainda sem emailHash. Cada valor e
 * decifrado de volta e comparado antes de gravar — se a chave estiver
 * errada ou algo corromper, falha sem escrever nada daquele lote.
 *
 *   dev:    npm run db:encrypt-pii
 *   Docker: node dist/scripts/encryptUserPii.js
 */
import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";
import { prisma } from "@infrastructure/database/prismaClient";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";
import { emailContext, nameContext } from "@infrastructure/database/PrismaUserRepository";

const BATCH_SIZE = 500;

interface LegacyUserRow {
  id: string;
  name: string;
  email: string;
}

async function legacyColumnsExist(): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*)::bigint AS count FROM information_schema.columns
    WHERE table_name = 'users' AND column_name IN ('email', 'name')`;
  return Number(rows[0]?.count ?? 0) === 2;
}

async function main(): Promise<void> {
  if (!(await legacyColumnsExist())) {
    logger.info("encrypt_pii.nothing_to_do", { reason: "colunas em texto puro ja foram removidas" });
    return;
  }

  const crypto = new FieldEncryption(env.DATA_ENCRYPTION_KEY, env.BLIND_INDEX_KEY);
  let total = 0;

  for (;;) {
    // Colunas antigas nao existem mais no schema do Prisma — leitura via SQL
    // parametrizado ($queryRaw com template, nunca concatenacao).
    const rows = await prisma.$queryRaw<LegacyUserRow[]>`
      SELECT id, name, email FROM "users" WHERE "emailHash" IS NULL ORDER BY id LIMIT ${BATCH_SIZE}`;
    if (rows.length === 0) break;

    const updates = rows.map((row) => {
      const email = row.email.trim().toLowerCase(); // mesma normalizacao do Email.create
      const nameEncrypted = crypto.encrypt(row.name, nameContext(row.id));
      const emailEncrypted = crypto.encrypt(email, emailContext(row.id));
      if (crypto.decrypt(nameEncrypted, nameContext(row.id)) !== row.name || crypto.decrypt(emailEncrypted, emailContext(row.id)) !== email) {
        throw new Error(`Verificacao de ida e volta falhou para o usuario ${row.id}`);
      }
      return prisma.user.update({
        where: { id: row.id },
        data: { nameEncrypted, emailEncrypted, emailHash: crypto.blindIndex(email) },
      });
    });

    await prisma.$transaction(updates);
    total += rows.length;
    logger.info("encrypt_pii.batch_done", { batch: rows.length, total });
  }

  logger.info("encrypt_pii.completed", { total });
}

main()
  .catch((err) => {
    logger.error("encrypt_pii.failed", { message: err instanceof Error ? err.message : String(err) });
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
