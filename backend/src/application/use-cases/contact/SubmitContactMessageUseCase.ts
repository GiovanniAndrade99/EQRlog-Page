import { randomUUID } from "node:crypto";
import { IContactNotifier } from "@application/interfaces/IContactNotifier";
import { ContactKind, ContactMessageData, IContactMessageRepository } from "@domain/repositories/IContactMessageRepository";
import { logger } from "@shared/logging/logger";

export interface SubmitContactMessageInput {
  kind: ContactKind;
  name: string;
  email: string;
  message: string;
  extra?: Record<string, string | undefined>;
}

export class SubmitContactMessageUseCase {
  constructor(
    private readonly repository: IContactMessageRepository,
    private readonly notifier: IContactNotifier,
  ) {}

  async execute(input: SubmitContactMessageInput): Promise<{ id: string }> {
    const now = new Date();
    const id = randomUUID();
    // Descarta campos extras vazios; se nao sobrar nenhum, a coluna fica nula.
    const extra: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.extra ?? {})) {
      if (value && value.trim()) extra[key] = value.trim();
    }
    const data: ContactMessageData = {
      id,
      kind: input.kind,
      name: input.name,
      email: input.email.toLowerCase(),
      message: input.message,
      extra: Object.keys(extra).length ? extra : null,
      consentAt: now, // o schema so deixa chegar aqui com consent === true
      createdAt: now,
    };
    await this.repository.save(data);
    // Auditoria sem dado pessoal: so id e tipo.
    logger.audit("contact.received", { contactId: id, kind: input.kind });
    // A mensagem ja esta salva: se o e-mail falhar, a pessoa nao ve erro e a
    // equipe ainda le pelo `npm run contact:list`.
    try {
      await this.notifier.notify(data);
    } catch (error) {
      logger.warn("contact.notify_failed", { contactId: id, error: error instanceof Error ? error.message : String(error) });
    }
    return { id };
  }
}
