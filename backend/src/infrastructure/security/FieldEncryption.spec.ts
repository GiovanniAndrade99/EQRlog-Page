import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";

const key = () => randomBytes(32).toString("base64");

describe("FieldEncryption", () => {
  const crypto = new FieldEncryption(key());
  const ctx = "contact_messages.email:user-1";

  it("cifra e decifra de volta o mesmo valor", () => {
    const payload = crypto.encrypt("maria@eqrlog.com", ctx);
    expect(payload.startsWith("v1:")).toBe(true);
    expect(payload).not.toContain("maria");
    expect(crypto.decrypt(payload, ctx)).toBe("maria@eqrlog.com");
  });

  it("o mesmo valor gera textos cifrados diferentes (IV aleatorio)", () => {
    expect(crypto.encrypt("maria@eqrlog.com", ctx)).not.toBe(crypto.encrypt("maria@eqrlog.com", ctx));
  });

  it("detecta adulteracao de um unico byte no banco", () => {
    const payload = crypto.encrypt("maria@eqrlog.com", ctx);
    const raw = Buffer.from(payload.slice(3), "base64");
    raw[raw.length - 1] ^= 0x01;
    expect(() => crypto.decrypt("v1:" + raw.toString("base64"), ctx)).toThrow();
  });

  it("nao decifra se o valor for movido pra outra linha ou coluna (AAD)", () => {
    const adminEmail = crypto.encrypt("admin@eqrlog.com", "contact_messages.email:admin-id");
    expect(() => crypto.decrypt(adminEmail, "contact_messages.email:atacante-id")).toThrow();
    expect(() => crypto.decrypt(adminEmail, "contact_messages.name:admin-id")).toThrow();
  });

  it("nao decifra com outra chave", () => {
    const other = new FieldEncryption(key());
    expect(() => other.decrypt(crypto.encrypt("x", ctx), ctx)).toThrow();
  });

  it("rejeita chaves que nao tem 32 bytes", () => {
    expect(() => new FieldEncryption(randomBytes(16).toString("base64"))).toThrow();
  });
});
