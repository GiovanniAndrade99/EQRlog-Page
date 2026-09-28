import { ExpenseSummaryRow, IExpenseRepository } from "@domain/repositories/IExpenseRepository";
import { Role } from "@domain/entities/User";

export interface GetExpenseSummaryInput {
  callerRole: Role;
  callerId: string;
}

export interface ExpenseSummaryOutput {
  rows: ExpenseSummaryRow[];
  totalCents: number;
  totalCount: number;
}

export class GetExpenseSummaryUseCase {
  constructor(private readonly expenseRepository: IExpenseRepository) {}

  async execute(input: GetExpenseSummaryInput): Promise<ExpenseSummaryOutput> {
    // USER so ve o resumo das proprias despesas.
    const requesterId = input.callerRole === "USER" ? input.callerId : undefined;
    const rows = await this.expenseRepository.summary(requesterId);

    const totalCents = rows.reduce((sum, r) => sum + r.totalCents, 0);
    const totalCount = rows.reduce((sum, r) => sum + r.count, 0);

    return { rows, totalCents, totalCount };
  }
}
