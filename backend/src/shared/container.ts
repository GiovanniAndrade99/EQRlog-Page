import { RequestHandler } from "express";
import { prisma } from "@infrastructure/database/prismaClient";
import { PrismaUserRepository } from "@infrastructure/database/PrismaUserRepository";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";
import { PrismaRefreshTokenRepository } from "@infrastructure/database/PrismaRefreshTokenRepository";
import { PrismaExpenseRepository } from "@infrastructure/database/PrismaExpenseRepository";
import { PrismaContactMessageRepository } from "@infrastructure/database/PrismaContactMessageRepository";
import { BcryptHasher } from "@infrastructure/security/BcryptHasher";
import { JwtTokenService } from "@infrastructure/security/JwtTokenService";

import { RegisterUserUseCase } from "@application/use-cases/auth/RegisterUserUseCase";
import { LoginUseCase } from "@application/use-cases/auth/LoginUseCase";
import { RefreshTokenUseCase } from "@application/use-cases/auth/RefreshTokenUseCase";
import { PurgeExpiredSessionsUseCase } from "@application/use-cases/auth/PurgeExpiredSessionsUseCase";
import { LogoutUseCase } from "@application/use-cases/auth/LogoutUseCase";
import { GetCurrentUserUseCase } from "@application/use-cases/auth/GetCurrentUserUseCase";
import { CreateExpenseUseCase } from "@application/use-cases/expenses/CreateExpenseUseCase";
import { ListExpensesUseCase } from "@application/use-cases/expenses/ListExpensesUseCase";
import { GetExpenseSummaryUseCase } from "@application/use-cases/expenses/GetExpenseSummaryUseCase";
import { UpdateExpenseStatusUseCase } from "@application/use-cases/expenses/UpdateExpenseStatusUseCase";
import { DeleteExpenseUseCase } from "@application/use-cases/expenses/DeleteExpenseUseCase";
import { SubmitContactMessageUseCase } from "@application/use-cases/contact/SubmitContactMessageUseCase";
import { IContactNotifier } from "@application/interfaces/IContactNotifier";
import { NoopContactNotifier, SmtpContactNotifier } from "@infrastructure/notifications/SmtpContactNotifier";

import { AuthController } from "@interfaces/http/controllers/AuthController";
import { ExpenseController } from "@interfaces/http/controllers/ExpenseController";
import { HealthController } from "@interfaces/http/controllers/HealthController";
import { ContactController } from "@interfaces/http/controllers/ContactController";
import { makeAuthMiddleware } from "@interfaces/http/middlewares/auth.middleware";

import { env } from "@shared/config/env";
import { logger } from "@shared/logging/logger";
import { parseDurationToMs } from "@shared/config/duration";

/**
 * Composition root manual (sem framework de DI). Cada dependencia e
 * construida uma vez aqui e injetada via construtor nas camadas superiores —
 * e o que permite trocar, por exemplo, PrismaUserRepository por um repositorio
 * in-memory nos testes sem tocar em nenhuma linha de use case ou controller.
 */
export class Container {
  readonly authController: AuthController;
  readonly expenseController: ExpenseController;
  readonly healthController: HealthController;
  readonly contactController: ContactController;
  readonly authMiddleware: RequestHandler;
  readonly purgeExpiredSessions: PurgeExpiredSessionsUseCase;

  constructor() {
    // --- infraestrutura ---
    const fieldEncryption = new FieldEncryption(env.DATA_ENCRYPTION_KEY, env.BLIND_INDEX_KEY);
    const userRepository = new PrismaUserRepository(prisma, fieldEncryption);
    const refreshTokenRepository = new PrismaRefreshTokenRepository(prisma);
    const expenseRepository = new PrismaExpenseRepository(prisma);
    const hasher = new BcryptHasher(env.BCRYPT_SALT_ROUNDS);
    const tokenService = new JwtTokenService({
      accessSecret: env.JWT_ACCESS_SECRET,
      accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
    const refreshTokenTtlMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN);

    // --- casos de uso: auth ---
    const registerUseCase = new RegisterUserUseCase(userRepository, hasher);
    const loginUseCase = new LoginUseCase(userRepository, refreshTokenRepository, hasher, tokenService, refreshTokenTtlMs);
    const refreshUseCase = new RefreshTokenUseCase(userRepository, refreshTokenRepository, tokenService, refreshTokenTtlMs);
    const logoutUseCase = new LogoutUseCase(refreshTokenRepository, tokenService);
    const getCurrentUserUseCase = new GetCurrentUserUseCase(userRepository);

    // --- casos de uso: despesas ---
    const createExpenseUseCase = new CreateExpenseUseCase(expenseRepository);
    const listExpensesUseCase = new ListExpensesUseCase(expenseRepository);
    const summaryUseCase = new GetExpenseSummaryUseCase(expenseRepository);
    const updateStatusUseCase = new UpdateExpenseStatusUseCase(expenseRepository);
    const deleteExpenseUseCase = new DeleteExpenseUseCase(expenseRepository);

    // --- interface HTTP ---
    this.authController = new AuthController(registerUseCase, loginUseCase, refreshUseCase, logoutUseCase, getCurrentUserUseCase);
    this.expenseController = new ExpenseController(
      createExpenseUseCase,
      listExpensesUseCase,
      summaryUseCase,
      updateStatusUseCase,
      deleteExpenseUseCase,
    );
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
    this.authMiddleware = makeAuthMiddleware(tokenService, userRepository);
    this.purgeExpiredSessions = new PurgeExpiredSessionsUseCase(refreshTokenRepository, env.SESSION_RETENTION_DAYS);
  }
}
