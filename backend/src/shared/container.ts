import { prisma } from "@infrastructure/database/prismaClient";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";
import { PrismaContactMessageRepository } from "@infrastructure/database/PrismaContactMessageRepository";

import { SubmitContactMessageUseCase } from "@application/use-cases/contact/SubmitContactMessageUseCase";
import { IContactNotifier } from "@application/interfaces/IContactNotifier";
import { NoopContactNotifier, SmtpContactNotifier } from "@infrastructure/notifications/SmtpContactNotifier";

import { HealthController } from "@interfaces/http/controllers/HealthController";
import { ContactController } from "@interfaces/http/controllers/ContactController";

import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";

/**
 * Composition root manual (sem framework de DI). Cada dependencia e
 * construida uma vez aqui e injetada via construtor nas camadas superiores —
 * e o que permite trocar, por exemplo, PrismaContactMessageRepository por um repositorio
 * in-memory nos testes sem tocar em nenhuma linha de use case ou controller.
 */
export class Container {
  readonly healthController: HealthController;
  readonly contactController: ContactController;

  constructor() {
    // --- infraestrutura ---
    const fieldEncryption = new FieldEncryption(env.DATA_ENCRYPTION_KEY);

    this.healthController = new HealthController(prisma);
    // Usuario sem senha = configuracao incompleta: desliga o aviso em vez de
    // tentar autenticar (e falhar) a cada mensagem recebida.
    const smtpReady = Boolean(env.SMTP_HOST && (!env.SMTP_USER || env.SMTP_PASS));
    const contactNotifier: IContactNotifier = smtpReady && env.SMTP_HOST
      ? new SmtpContactNotifier({
          host: env.SMTP_HOST,
          port: env.SMTP_PORT,
          secure: env.SMTP_SECURE,
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
          from: env.CONTACT_NOTIFY_FROM ?? env.SMTP_USER ?? env.CONTACT_NOTIFY_TO,
          to: env.CONTACT_NOTIFY_TO,
        })
      : new NoopContactNotifier();
    if (!smtpReady) {
      logger.warn("contact.notify_disabled", { reason: env.SMTP_HOST ? "SMTP_PASS nao configurado" : "SMTP_HOST nao configurado" });
    }
    this.contactController = new ContactController(
      new SubmitContactMessageUseCase(new PrismaContactMessageRepository(prisma, fieldEncryption), contactNotifier),
    );
  }
}
