import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { FieldEncryption } from "@infrastructure/security/FieldEncryption";

const key = () => randomBytes(32).toString("base64");

describe("FieldEncryption", () => {
  const crypto = new FieldEncryption(key(), key());
  const ctx = "users.email:user-1";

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
    const adminEmail = crypto.encrypt("admin@eqrlog.com", "users.email:admin-id");
    expect(() => crypto.decrypt(adminEmail, "users.email:atacante-id")).toThrow();
    expect(() => crypto.decrypt(adminEmail, "users.name:admin-id")).toThrow();
  });

  it("nao decifra com outra chave", () => {
    const other = new FieldEncryption(key(), key());
    expect(() => other.decrypt(crypto.encrypt("x", ctx), ctx)).toThrow();
  });

  it("indice cego e deterministico, depende da chave e nao contem o e-mail", () => {
    const idx = crypto.blindIndex("maria@eqrlog.com");
    expect(crypto.blindIndex("maria@eqrlog.com")).toBe(idx);
    expect(new FieldEncryption(key(), key()).blindIndex("maria@eqrlog.com")).not.toBe(idx);
    expect(idx).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejeita chaves que nao tem 32 bytes", () => {
    expect(() => new FieldEncryption(randomBytes(16).toString("base64"), key())).toThrow();
  });
});
