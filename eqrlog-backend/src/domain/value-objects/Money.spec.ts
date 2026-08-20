import { describe, expect, it } from "vitest";
import { Money } from "@domain/value-objects/Money";
import { InvalidMoneyAmountError } from "@domain/errors/DomainErrors";

describe("Money", () => {
  it("cria a partir de centavos", () => {
    const money = Money.fromCents(15050);
    expect(money.valueInCents).toBe(15050);
    expect(money.valueInReais).toBe(150.5);
  });

  it("rejeita valores negativos", () => {
    expect(() => Money.fromCents(-1)).toThrow(InvalidMoneyAmountError);
  });

  it("rejeita valores nao inteiros (fracao de centavo)", () => {
    expect(() => Money.fromCents(10.5)).toThrow(InvalidMoneyAmountError);
  });

  it("formata em BRL", () => {
    const money = Money.fromCents(150000);
    expect(money.format()).toContain("1.500,00");
  });

  it("soma dois valores", () => {
    const total = Money.fromCents(1000).add(Money.fromCents(250));
    expect(total.valueInCents).toBe(1250);
  });
});
