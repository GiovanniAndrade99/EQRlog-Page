import { InvalidMoneyAmountError } from "@domain/errors/DomainErrors";

/**
 * Value Object monetario. Armazena sempre em CENTAVOS (inteiro) para evitar
 * os erros classicos de arredondamento de ponto flutuante com dinheiro.
 */
export class Money {
  private readonly cents: number;

  private constructor(cents: number) {
    this.cents = cents;
  }

  static fromCents(cents: number): Money {
    if (!Number.isInteger(cents) || cents < 0) {
      throw new InvalidMoneyAmountError("O valor deve ser um numero inteiro de centavos, maior ou igual a zero");
    }
    if (cents > 1_000_000_000_00) {
      throw new InvalidMoneyAmountError("Valor acima do limite permitido");
    }
    return new Money(cents);
  }

  static fromReais(reais: number): Money {
    return Money.fromCents(Math.round(reais * 100));
  }

  get valueInCents(): number {
    return this.cents;
  }

  get valueInReais(): number {
    return this.cents / 100;
  }

  add(other: Money): Money {
    return Money.fromCents(this.cents + other.cents);
  }

  format(): string {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(this.valueInReais);
  }
}
