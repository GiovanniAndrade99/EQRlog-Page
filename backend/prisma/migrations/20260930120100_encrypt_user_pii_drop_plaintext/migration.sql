-- Criptografia de nome/e-mail — ETAPA 3 de 3 (destrutiva).
-- Trava: se algum usuario ainda nao foi cifrado (backfill da ETAPA 2 nao
-- rodou ou falhou no meio), aborta ANTES de apagar qualquer coluna — o
-- texto puro so some quando ja existe copia cifrada de todas as linhas.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "users"
    WHERE "nameEncrypted" IS NULL OR "emailEncrypted" IS NULL OR "emailHash" IS NULL
  ) THEN
    RAISE EXCEPTION 'Existem usuarios sem nome/e-mail cifrado. Rode o backfill (npm run db:encrypt-pii) antes desta migration.';
  END IF;
END $$;

ALTER TABLE "users" ALTER COLUMN "nameEncrypted" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "emailEncrypted" SET NOT NULL;
ALTER TABLE "users" ALTER COLUMN "emailHash" SET NOT NULL;
CREATE UNIQUE INDEX "users_emailHash_key" ON "users"("emailHash");

DROP INDEX "users_email_key";
ALTER TABLE "users" DROP COLUMN "email";
ALTER TABLE "users" DROP COLUMN "name";
