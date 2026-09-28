-- Janela de contagem de falhas de login: as tentativas erradas so contam
-- dentro de uma janela de tempo (ver User.registerFailedLogin).
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "failedLoginWindowStart" TIMESTAMP(3);
