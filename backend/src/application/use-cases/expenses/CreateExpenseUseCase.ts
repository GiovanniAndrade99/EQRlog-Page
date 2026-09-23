import { randomUUID } from "node:crypto";
import { Expense, ExpenseCategory } from "@domain/entities/Expense";
import { Money } from "@domain/value-objects/Money";
import { IExpenseRepository } from "@domain/repositories/IExpenseRepository";
import { logger } from "@shared/logging/logger";

export interface CreateExpenseInput {
  description: string;
  amountCents: number;
  category: ExpenseCategory;
  notes?: string;
  requesterId: string;
}

export class CreateExpenseUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(input: CreateExpenseInput): Promise<ReturnType<Expense["toPublic"]>> {
    const now = new Date();
    const expense = Expense.create({
      id: randomUUID(),
      description: input.description.trim(),
      amount: Money.fromCents(input.amountCents),
      category: input.category,
      notes: input.notes?.trim() || null,
      requesterId: input.requesterId,
      createdAt: now,
      updatedAt: now,
    });

    await this.expenseRepository.save(expense);
    logger.audit("expense.created", { expenseId: expense.id, requesterId: input.requesterId, amountCents: input.amountCents });

    return expense.toPublic();
  }
}
