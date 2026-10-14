import { describe, expect, it } from "vitest";
import { SubmitContactMessageUseCase } from "@application/use-cases/contact/SubmitContactMessageUseCase";
import { ContactMessageData, IContactMessageRepository } from "@domain/repositories/IContactMessageRepository";
import { contactSchema } from "@interfaces/http/validators/contact.schema";
import { IContactNotifier } from "@application/interfaces/IContactNotifier";
import { buildContactEmail } from "@infrastructure/notifications/SmtpContactNotifier";

class InMemoryContactRepository implements IContactMessageRepository {
  saved: ContactMessageData[] = [];
  async save(data: ContactMessageData) { this.saved.push(data); }
  async list() { return this.saved; }
}

class FakeNotifier implements IContactNotifier {
  sent: ContactMessageData[] = [];
  constructor(private readonly fail = false) {}
  async notify(data: ContactMessageData) {
    if (this.fail) throw new Error("smtp down");
    this.sent.push(data);
  }
}

describe("SubmitContactMessageUseCase", () => {
  it("saves the message, lowercases the e-mail and drops empty extras", async () => {
    const repo = new InMemoryContactRepository();
    await new SubmitContactMessageUseCase(repo, new FakeNotifier()).execute({
      kind: "PARTNERSHIP", name: "Ana", email: "Ana@Empresa.COM", message: "Quero conversar",
      extra: { company: " Fundo X ", profile: "", link: "   " },
    });
    expect(repo.saved).toHaveLength(1);
    expect(repo.saved[0].email).toBe("ana@empresa.com");
    expect(repo.saved[0].extra).toEqual({ company: "Fundo X" });
  });

  it("stores null extra when nothing was filled in", async () => {
    const repo = new InMemoryContactRepository();
    await new SubmitContactMessageUseCase(repo, new FakeNotifier()).execute({ kind: "QUESTION", name: "Beto", email: "b@b.com", message: "Como funciona?" });
    expect(repo.saved[0].extra).toBeNull();
  });
});

describe("contact e-mail notification", () => {
  const input = {
    kind: "QUOTE" as const, name: "Carla", email: "carla@transp.com", message: "Origem: Campinas / SP",
    extra: { origin: "Campinas / SP", weightKg: "12000" },
  };

  it("notifies the sales team after saving", async () => {
    const repo = new InMemoryContactRepository();
    const notifier = new FakeNotifier();
    const { id } = await new SubmitContactMessageUseCase(repo, notifier).execute(input);
    expect(notifier.sent).toHaveLength(1);
    expect(notifier.sent[0].id).toBe(id);
  });

  it("keeps the message saved and does not throw when the e-mail fails", async () => {
    const repo = new InMemoryContactRepository();
    await expect(new SubmitContactMessageUseCase(repo, new FakeNotifier(true)).execute(input)).resolves.toHaveProperty("id");
    expect(repo.saved).toHaveLength(1);
  });

  it("builds a readable e-mail with labelled fields and a single-line subject", () => {
    const { subject, text } = buildContactEmail({
      ...input, name: "Carla\nBcc: x@y.com", id: "abc", consentAt: new Date(), createdAt: new Date(),
    });
    expect(subject).toBe("[EQR.log] Pedido de cotação — Carla Bcc: x@y.com");
    expect(text).toContain("Origem: Campinas / SP");
    expect(text).toContain("Peso (kg): 12000");
  });
});

describe("contactSchema", () => {
  const valid = { kind: "QUESTION", name: "Beto", email: "b@b.com", message: "Como funciona?", consent: true };

  it("accepts a valid payload", () => {
    expect(contactSchema.safeParse(valid).success).toBe(true);
  });

  it("accepts a freight quote with its extra fields", () => {
    const quote = {
      ...valid,
      kind: "QUOTE",
      message: "Origem: Campinas / SP\nDestino: Curitiba / PR",
      extra: { origin: "Campinas / SP", destination: "Curitiba / PR", cargoType: "Lotação (FTL)", pickupDate: "2026-11-03", weightKg: "12000", phone: "11 90000-0000", volume: "18 pallets" },
    };
    expect(contactSchema.safeParse(quote).success).toBe(true);
  });

  it("requires explicit consent", () => {
    expect(contactSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, consent: undefined }).success).toBe(false);
  });

  it("rejects unknown kinds, unknown extra keys and oversized messages", () => {
    expect(contactSchema.safeParse({ ...valid, kind: "ADMIN" }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, extra: { role: "ADMIN" } }).success).toBe(false);
    expect(contactSchema.safeParse({ ...valid, message: "x".repeat(4001) }).success).toBe(false);
  });
});
