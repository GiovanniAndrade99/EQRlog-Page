import { PrismaClient } from "@prisma/client";
import { ContactMessageData, IContactMessageRepository } from "@domain/repositories/IContactMessageRepository";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";

// Contexto (AAD) por coluna E linha, como em users: um valor cifrado nao
// decifra se for copiado pra outra linha ou coluna.
const ctx = (column: string, id: string) => `contact_messages.${column}:${id}`;

export class PrismaContactMessageRepository implements IContactMessageRepository {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly crypto: FieldEncryption,
  ) {}

  async save(d: ContactMessageData): Promise<void> {
    await this.prisma.contactMessage.create({
      data: {
        id: d.id,
        kind: d.kind,
        nameEncrypted: this.crypto.encrypt(d.name, ctx("name", d.id)),
        emailEncrypted: this.crypto.encrypt(d.email, ctx("email", d.id)),
        messageEncrypted: this.crypto.encrypt(d.message, ctx("message", d.id)),
        extraEncrypted: d.extra ? this.crypto.encrypt(JSON.stringify(d.extra), ctx("extra", d.id)) : null,
        consentAt: d.consentAt,
        createdAt: d.createdAt,
      },
    });
  }

  async list(limit: number): Promise<ContactMessageData[]> {
    const rows = await this.prisma.contactMessage.findMany({ orderBy: { createdAt: "desc" }, take: limit });
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      name: this.crypto.decrypt(r.nameEncrypted, ctx("name", r.id)),
      email: this.crypto.decrypt(r.emailEncrypted, ctx("email", r.id)),
      message: this.crypto.decrypt(r.messageEncrypted, ctx("message", r.id)),
      extra: r.extraEncrypted ? (JSON.parse(this.crypto.decrypt(r.extraEncrypted, ctx("extra", r.id))) as Record<string, string>) : null,
      consentAt: r.consentAt,
      createdAt: r.createdAt,
    }));
  }
}
