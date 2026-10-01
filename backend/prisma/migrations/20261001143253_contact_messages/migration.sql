-- CreateEnum
CREATE TYPE "ContactKind" AS ENUM ('PARTNERSHIP', 'QUESTION', 'CAREER');

-- CreateTable
CREATE TABLE "contact_messages" (
    "id" TEXT NOT NULL,
    "kind" "ContactKind" NOT NULL,
    "nameEncrypted" TEXT NOT NULL,
    "emailEncrypted" TEXT NOT NULL,
    "messageEncrypted" TEXT NOT NULL,
    "extraEncrypted" TEXT,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "contact_messages_createdAt_idx" ON "contact_messages"("createdAt");
