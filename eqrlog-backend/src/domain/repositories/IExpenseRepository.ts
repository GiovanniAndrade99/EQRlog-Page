import { Expense, ExpenseCategory, ExpenseStatus } from "@domain/entities/Expense";

export interface ExpenseFilters {
  status?: ExpenseStatus;
  category?: ExpenseCategory;
  requesterId?: string;
  fromDate?: Date;
  toDate?: Date;
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ExpenseSummaryRow {
  category: ExpenseCategory;
  status: ExpenseStatus;
  totalCents: number;
  count: number;
}

export interface IExpenseRepository {
  findById(id: string): Promise<Expense | null>;
  save(expense: Expense): Promise<void>;
  update(expense: Expense): Promise<void>;
  delete(id: string): Promise<void>;
  list(filters: ExpenseFilters): Promise<PaginatedResult<Expense>>;
  summary(requesterId?: string): Promise<ExpenseSummaryRow[]>;
}
