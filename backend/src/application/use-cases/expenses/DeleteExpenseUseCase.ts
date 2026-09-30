import { IExpenseRepository } from "@domain/repositories/IExpenseRepository";
import { ExpenseNotFoundError } from "@domain/errors/DomainErrors";
import { Role } from "@domain/entities/User";
import { logger } from "@shared/logging/logger";

export interface DeleteExpenseInput {
  expenseId: string;
  callerId: string;
  callerRole: Role;
}

export class DeleteExpenseUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(input: DeleteExpenseInput): Promise<void> {
    const expense = await this.expenseRepository.findById(input.expenseId);
    if (!expense) throw new ExpenseNotFoundError();

    const isOwner = expense.requesterId === input.callerId;
    const isAdmin = input.callerRole === "ADMIN";
    if (!isOwner && !isAdmin) {
      // 404, nao 403: um 403 confirmaria que o id existe e e de outra pessoa.
      logger.audit("expense.delete_denied", { expenseId: expense.id, callerId: input.callerId });
      throw new ExpenseNotFoundError();
    }

    // assertEditable garante que despesas ja aprovadas/pagas nao sejam apagadas
    // silenciosamente (perda de rastro de auditoria financeira).
    expense.assertEditable();

    await this.expenseRepository.delete(expense.id);
    logger.audit("expense.deleted", { expenseId: expense.id, callerId: input.callerId });
  }
}
