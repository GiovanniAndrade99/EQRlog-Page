-- Criptografia de nome/e-mail — ETAPA 1 de 3 (nao destrutiva).
-- Cria as colunas cifradas, ainda anulaveis. As colunas antigas em texto
-- puro continuam existindo ate a ETAPA 3.
--
-- ETAPA 2 (fora do SQL, precisa da chave): rodar o backfill
--   npm run db:encrypt-pii        (dev)
--   node dist/scripts/encryptUserPii.js   (imagem Docker)
-- ETAPA 3: migration 20260930120100_encrypt_user_pii_drop_plaintext.
ALTER TABLE "users" ADD COLUMN "nameEncrypted" TEXT;
ALTER TABLE "users" ADD COLUMN "emailEncrypted" TEXT;
ALTER TABLE "users" ADD COLUMN "emailHash" TEXT;
