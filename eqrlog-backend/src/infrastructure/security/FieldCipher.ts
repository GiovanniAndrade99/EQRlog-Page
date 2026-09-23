import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { env } from "@shared/config/env";

/**
 * Criptografia simetrica (AES-256-GCM) para campos sensiveis em banco —
 * nao confundir com hash de senha (bcrypt) nem com hash de refresh token
 * (SHA-256): aqui o valor precisa ser RECUPERADO depois, entao e criptografia
 * reversivel, nao hash.
 *
 * Nenhuma coluna do schema usa isso hoje — e infraestrutura pronta pra
 * quando um campo genuinamente sensivel existir (numero de documento, dado
 * bancario etc.). Usar isso em algo que nao precisa (ex.: um campo de texto
 * livre qualquer) so adiciona complexidade sem ganho de seguranca real —
 * a maioria dos dados do sistema ja fica protegida por controle de acesso
 * (RBAC) e criptografia em disco no nivel de infraestrutura.
 *
 * Formato do valor armazenado: "<iv_hex>:<authTag_hex>:<ciphertext_hex>" —
 * IV aleatorio por chamada (nunca reaproveitado com a mesma chave).
 */

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96 bits — tamanho recomendado de IV para GCM

function getKey(): Buffer {
  if (!env.FIELD_ENCRYPTION_KEY) {
    throw new Error(
      "FIELD_ENCRYPTION_KEY nao configurada — necessaria para usar FieldCipher. " +
        'Gere uma com: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
  }
  return Buffer.from(env.FIELD_ENCRYPTION_KEY, "hex");
}

export function encryptField(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptField(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 3) {
    throw new Error("Valor criptografado em formato invalido");
  }
  const [ivHex, authTagHex, ciphertextHex] = parts as [string, string, string];
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(ciphertextHex, "hex")), decipher.final()]);
  return plaintext.toString("utf8");
}
