import { describe, expect, it, beforeEach } from "vitest";
import { UpdateExpenseStatusUseCase } from "@application/use-cases/expenses/UpdateExpenseStatusUseCase";
import { ExpenseFilters, ExpenseSummaryRow, IExpenseRepository, PaginatedResult } from "@domain/repositories/IExpenseRepository";
import { Expense } from "@domain/entities/Expense";
import { Money } from "@domain/value-objects/Money";
import { ForbiddenError } from "@shared/errors/AppError";

class InMemoryExpenseRepository implements IExpenseRepository {
  private expenses = new Map<string, Expense>();

  seed(expense: Expense) {
    this.expenses.set(expense.id, expense);
  }

  async findById(id: string) {
    return this.expenses.get(id) ?? null;
  }

  async save(expense: Expense) {
    this.expenses.set(expense.id, expense);
  }

  async update(expense: Expense) {
    this.expenses.set(expense.id, expense);
  }

  async delete(id: string) {
    this.expenses.delete(id);
  }

  async list(filters: ExpenseFilters): Promise<PaginatedResult<Expense>> {
    const items = [...this.expenses.values()];
    return { items, total: items.length, page: filters.page, pageSize: filters.pageSize };
  }

  async summary(): Promise<ExpenseSummaryRow[]> {
    return [];
  }
}

const MANAGER_ID = "11111111-1111-1111-1111-111111111111";
const OTHER_MANAGER_ID = "22222222-2222-2222-2222-222222222222";

function makeExpense(requesterId: string): Expense {
  const now = new Date();
  return Expense.create({
    id: "33333333-3333-3333-3333-333333333333",
    description: "Pedagio Via Dutra",
    amount: Money.fromCents(5_000_000),
    category: "TOLL",
    notes: null,
    requesterId,
    createdAt: now,
    updatedAt: now,
  });
}

describe("UpdateExpenseStatusUseCase", () => {
  let repo: InMemoryExpenseRepository;
  let useCase: UpdateExpenseStatusUseCase;

  beforeEach(() => {
    repo = new InMemoryExpenseRepository();
    useCase = new UpdateExpenseStatusUseCase(repo);
  });

  it("impede que um MANAGER aprove a propria despesa", async () => {
    const expense = makeExpense(MANAGER_ID);
    repo.seed(expense);

    await expect(
      useCase.execute({ expenseId: expense.id, newStatus: "APPROVED", callerId: MANAGER_ID, callerRole: "MANAGER" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(expense.status).toBe("PENDING");
  });

  it("impede que um ADMIN marque como paga a propria despesa ja aprovada por outro", async () => {
    const expense = makeExpense(MANAGER_ID);
    expense.transitionTo("APPROVED", OTHER_MANAGER_ID);
    repo.seed(expense);

    await expect(
      useCase.execute({ expenseId: expense.id, newStatus: "PAID", callerId: MANAGER_ID, callerRole: "ADMIN" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(expense.status).toBe("APPROVED");
  });

  it("permite que outro gestor aprove a despesa", async () => {
    const expense = makeExpense(MANAGER_ID);
    repo.seed(expense);

    const result = await useCase.execute({ expenseId: expense.id, newStatus: "APPROVED", callerId: OTHER_MANAGER_ID, callerRole: "MANAGER" });

    expect(result.status).toBe("APPROVED");
    expect(result.approverId).toBe(OTHER_MANAGER_ID);
  });

  it("continua barrando USER comum", async () => {
    const expense = makeExpense(MANAGER_ID);
    repo.seed(expense);

    await expect(
      useCase.execute({ expenseId: expense.id, newStatus: "APPROVED", callerId: OTHER_MANAGER_ID, callerRole: "USER" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
