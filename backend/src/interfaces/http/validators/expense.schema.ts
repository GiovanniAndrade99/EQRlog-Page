import { z } from "zod";

const categoryEnum = z.enum([
  "FUEL",
  "TOLL",
  "MAINTENANCE",
  "DRIVER_REIMBURSEMENT",
  "INSURANCE",
  "SALARY",
  "ADMINISTRATIVE",
  "OTHER",
]);

const statusEnum = z.enum(["PENDING", "APPROVED", "REJECTED", "PAID"]);

export const createExpenseSchema = z.object({
  description: z.string().trim().min(3, "Descricao muito curta").max(300),
  amountCents: z.number().int().positive("O valor deve ser maior que zero").max(100_000_000_00),
  category: categoryEnum,
  notes: z.string().trim().max(1000).optional(),
});

export const updateExpenseStatusSchema = z.object({
  // PENDING e o estado inicial, nunca um destino valido de transicao — nao pode ser escolhido aqui.
  status: statusEnum.exclude(["PENDING"]),
});

export const listExpensesQuerySchema = z.object({
  status: statusEnum.optional(),
  category: categoryEnum.optional(),
  requesterId: z.string().uuid().optional(),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const expenseIdParamSchema = z.object({
  id: z.string().uuid("id invalido"),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseStatusInput = z.infer<typeof updateExpenseStatusSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
