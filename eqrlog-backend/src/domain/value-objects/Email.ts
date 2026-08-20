import { InvalidEmailError } from "@domain/errors/DomainErrors";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Value Object: garante que um e-mail valido e normalizado (lowercase, sem
 * espacos) e a UNICA forma de existir um "Email" no sistema — impossivel
 * construir um valor invalido, pois o construtor lanca no primeiro uso.
 */
export class Email {
  private readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static create(raw: string): Email {
    const normalized = raw.trim().toLowerCase();
    if (!normalized || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
      throw new InvalidEmailError(raw);
    }
    return new Email(normalized);
  }

  toString(): string {
    return this.value;
  }

  equals(other: Email): boolean {
    return this.value === other.value;
  }
}
