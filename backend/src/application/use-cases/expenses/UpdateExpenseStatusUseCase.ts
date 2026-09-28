import { ExpenseStatus } from "@domain/entities/Expense";
import { IExpenseRepository } from "@domain/repositories/IExpenseRepository";
import { ExpenseNotFoundError } from "@domain/errors/DomainErrors";
import { ForbiddenError } from "@shared/errors/AppError";
import { Role } from "@domain/entities/User";
import { logger } from "@shared/logging/logger";

export interface UpdateExpenseStatusInput {
  expenseId: string;
  newStatus: Exclude<ExpenseStatus, "PENDING">;
  callerId: string;
  callerRole: Role;
}

/** Somente ADMIN e MANAGER podem aprovar/rejeitar/pagar despesas. */
const ALLOWED_ROLES: Role[] = ["ADMIN", "MANAGER"];

export class UpdateExpenseStatusUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(input: UpdateExpenseStatusInput) {
    if (!ALLOWED_ROLES.includes(input.callerRole)) {
      logger.audit("expense.status_change_denied", { expenseId: input.expenseId, callerId: input.callerId, role: input.callerRole });
      throw new ForbiddenError("Apenas administradores ou gestores podem alterar o status de uma despesa");
    }

    const expense = await this.expenseRepository.findById(input.expenseId);
    if (!expense) throw new ExpenseNotFoundError();

    expense.transitionTo(input.newStatus, input.callerId);
    await this.expenseRepository.update(expense);

    logger.audit("expense.status_changed", {
      expenseId: expense.id,
      newStatus: input.newStatus,
      approverId: input.callerId,
    });

    return expense.toPublic();
  }
}
