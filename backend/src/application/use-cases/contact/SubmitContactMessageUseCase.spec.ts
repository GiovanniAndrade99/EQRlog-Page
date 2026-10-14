import { describe, expect, it } from "vitest";
import { SubmitContactMessageUseCase } from "@application/use-cases/contact/SubmitContactMessageUseCase";
import { ContactMessageData, IContactMessageRepository } from "@domain/repositories/IContactMessageRepository";
import { contactSchema } from "@interfaces/http/validators/contact.schema";

class InMemoryContactRepository implements IContactMessageRepository {
  saved: ContactMessageData[] = [];
  async save(data: ContactMessageData) { this.saved.push(data); }
  async list() { return this.saved; }
}

describe("SubmitContactMessageUseCase", () => {
  it("saves the message, lowercases the e-mail and drops empty extras", async () => {
    const repo = new InMemoryContactRepository();
    await new SubmitContactMessageUseCase(repo).execute({
      kind: "PARTNERSHIP", name: "Ana", email: "Ana@Empresa.COM", message: "Quero conversar",
      extra: { company: " Fundo X ", profile: "", link: "   " },
    });
    expect(repo.saved).toHaveLength(1);
    expect(repo.saved[0].email).toBe("ana@empresa.com");
    expect(repo.saved[0].extra).toEqual({ company: "Fundo X" });
  });

  it("stores null extra when nothing was filled in", async () => {
    const repo = new InMemoryContactRepository();
    await new SubmitContactMessageUseCase(repo).execute({ kind: "QUESTION", name: "Beto", email: "b@b.com", message: "Como funciona?" });
    expect(repo.saved[0].extra).toBeNull();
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
