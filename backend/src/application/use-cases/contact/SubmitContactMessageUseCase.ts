import { randomUUID } from "node:crypto";
import { ContactKind, IContactMessageRepository } from "@domain/repositories/IContactMessageRepository";
import { logger } from "@shared/logging/logger";

export interface SubmitContactMessageInput {
  kind: ContactKind;
  name: string;
  email: string;
  message: string;
  extra?: Record<string, string | undefined>;
}

export class SubmitContactMessageUseCase {
  constructor(private readonly repository: IContactMessageRepository) {}

  async execute(input: SubmitContactMessageInput): Promise<{ id: string }> {
    const now = new Date();
    const id = randomUUID();
    // Descarta campos extras vazios; se nao sobrar nenhum, a coluna fica nula.
    const extra: Record<string, string> = {};
    for (const [key, value] of Object.entries(input.extra ?? {})) {
      if (value && value.trim()) extra[key] = value.trim();
    }
    await this.repository.save({
      id,
      kind: input.kind,
      name: input.name,
      email: input.email.toLowerCase(),
      message: input.message,
      extra: Object.keys(extra).length ? extra : null,
      consentAt: now, // o schema so deixa chegar aqui com consent === true
      createdAt: now,
    });
    // Auditoria sem dado pessoal: so id e tipo.
    logger.audit("contact.received", { contactId: id, kind: input.kind });
    return { id };
  }
}
