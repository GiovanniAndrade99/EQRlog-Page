import { Expense } from "@domain/entities/Expense";
import { ExpenseFilters, IExpenseRepository, PaginatedResult } from "@domain/repositories/IExpenseRepository";
import { Role } from "@domain/entities/User";

export interface ListExpensesInput extends ExpenseFilters {
  /** Papel e id de quem esta fazendo a requisicao (nao confundir com o filtro `requesterId`). */
  callerRole: Role;
  callerId: string;
}

export class ListExpensesUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(input: ListExpensesInput): Promise<PaginatedResult<ReturnType<Expense["toPublic"]>>> {
    const { callerRole, callerId, ...filters } = input;

    // USER so pode ver as proprias despesas — regra de autorizacao aplicada aqui,
    // independente do filtro `requesterId` enviado na query string.
    // ADMIN/MANAGER podem opcionalmente filtrar por um requesterId especifico, ou ver todas.
    const scopedFilters: ExpenseFilters = {
      ...filters,
      requesterId: callerRole === "USER" ? callerId : filters.requesterId,
    };

    const result = await this.expenseRepository.list(scopedFilters);
    return { ...result, items: result.items.map((e) => e.toPublic()) };
  }
}
