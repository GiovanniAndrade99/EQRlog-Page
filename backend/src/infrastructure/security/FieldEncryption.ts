import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12; // tamanho recomendado pro GCM
const TAG_BYTES = 16;
const VERSION = "v1";

/**
 * Criptografia de campo (nome, e-mail) na camada de infraestrutura — o
 * dominio continua lidando com texto puro em memoria; so o que vai pro
 * banco e cifrado. Protege contra dump do banco, backup vazado, SQL
 * injection e acesso direto ao Postgres. NAO protege contra quem controla
 * o proprio servidor da API (a chave precisa estar la pra decifrar).
 *
 * Formato persistido: "v1:" + base64(iv | authTag | ciphertext).
 *  - AES-256-GCM: cifra E autentica — adulterar um byte no banco faz a
 *    decifragem falhar, em vez de devolver lixo.
 *  - AAD (associated data) amarra o valor cifrado a linha e coluna
 *    ("users.email:<id>"): mover o e-mail cifrado de um ADMIN pra outra
 *    linha nao decifra.
 *  - O prefixo de versao permite rotacionar a chave no futuro.
 */
export class FieldEncryption {
  private readonly dataKey: Buffer;
  private readonly indexKey: Buffer;

  constructor(dataKeyBase64: string, indexKeyBase64: string) {
    this.dataKey = Buffer.from(dataKeyBase64, "base64");
    this.indexKey = Buffer.from(indexKeyBase64, "base64");
    if (this.dataKey.length !== 32 || this.indexKey.length !== 32) {
      throw new Error("FieldEncryption: as chaves devem ter 32 bytes");
    }
  }

  encrypt(plaintext: string, context: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.dataKey, iv, { authTagLength: TAG_BYTES });
    cipher.setAAD(Buffer.from(context, "utf8"));
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${VERSION}:${Buffer.concat([iv, tag, ciphertext]).toString("base64")}`;
  }

  decrypt(payload: string, context: string): string {
    const [version, data] = payload.split(":", 2);
    if (version !== VERSION || !data) {
      throw new Error("FieldEncryption: formato ou versao desconhecida");
    }
    const raw = Buffer.from(data, "base64");
    const iv = raw.subarray(0, IV_BYTES);
    const tag = raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
    const ciphertext = raw.subarray(IV_BYTES + TAG_BYTES);
    const decipher = createDecipheriv(ALGORITHM, this.dataKey, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(context, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  }

  /**
   * Indice cego: HMAC deterministico do valor ja normalizado, pra buscar
   * por igualdade (login, e-mail duplicado) sem guardar o valor. Chave
   * separada da de cifragem — vazar o indice nao ajuda a decifrar nada.
   */
  blindIndex(normalizedValue: string): string {
    return createHmac("sha256", this.indexKey).update(normalizedValue, "utf8").digest("hex");
  }
}
