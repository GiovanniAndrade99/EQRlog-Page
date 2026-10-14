/**
 * Envia um e-mail de teste com a mesma configuracao SMTP que a API usa para
 * avisar sobre mensagens do site. Uso: npm run contact:test-email
 */
import { randomUUID } from "node:crypto";
import { env } from "@shared/config/env";
import { SmtpContactNotifier } from "@infrastructure/notifications/SmtpContactNotifier";

async function main(): Promise<void> {
  if (!env.SMTP_HOST) throw new Error("SMTP_HOST nao configurado no .env");
  if (env.SMTP_USER && !env.SMTP_PASS) throw new Error("SMTP_PASS nao configurado no .env");

  const notifier = new SmtpContactNotifier({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.CONTACT_NOTIFY_FROM ?? env.SMTP_USER ?? env.CONTACT_NOTIFY_TO,
    to: env.CONTACT_NOTIFY_TO,
  });
  const now = new Date();
  await notifier.notify({
    id: randomUUID(),
    kind: "QUOTE",
    name: "Teste de configuração",
    email: env.CONTACT_NOTIFY_TO,
    message: "E-mail de teste enviado por `npm run contact:test-email`. Se chegou, os avisos do site estão funcionando.",
    extra: { origin: "Ribeirão Preto / SP", destination: "São Paulo / SP", cargoType: "Lotação (FTL)", weightKg: "12000" },
    consentAt: now,
    createdAt: now,
  });
  console.log(`E-mail de teste enviado para ${env.CONTACT_NOTIFY_TO} via ${env.SMTP_HOST}:${env.SMTP_PORT}.`);
}

main().catch((error) => {
  console.error("Falha ao enviar:", error instanceof Error ? error.message : error);
  process.exit(1);
});
