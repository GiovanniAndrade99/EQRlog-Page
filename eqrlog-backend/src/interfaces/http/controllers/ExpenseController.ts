import { Request, Response } from "express";
import { CreateExpenseUseCase } from "@application/use-cases/expenses/CreateExpenseUseCase";
import { ListExpensesUseCase } from "@application/use-cases/expenses/ListExpensesUseCase";
import { GetExpenseSummaryUseCase } from "@application/use-cases/expenses/GetExpenseSummaryUseCase";
import { UpdateExpenseStatusUseCase } from "@application/use-cases/expenses/UpdateExpenseStatusUseCase";
import { DeleteExpenseUseCase } from "@application/use-cases/expenses/DeleteExpenseUseCase";
import { CreateExpenseInput, ListExpensesQuery, UpdateExpenseStatusInput } from "@interfaces/http/validators/expense.schema";
import { UnauthorizedError } from "@shared/errors/AppError";

export class ExpenseController {
  constructor(
    private readonly createUseCase: CreateExpenseUseCase,
    private readonly listUseCase: ListExpensesUseCase,
    private readonly summaryUseCase: GetExpenseSummaryUseCase,
    private readonly updateStatusUseCase: UpdateExpenseStatusUseCase,
    private readonly deleteUseCase: DeleteExpenseUseCase,
  ) {}

  private requireUser(req: Request) {
    if (!req.user) throw new UnauthorizedError();
    return req.user;
  }

  create = async (req: Request, res: Response): Promise<void> => {
    const user = this.requireUser(req);
    const input = req.body as CreateExpenseInput;
    const expense = await this.createUseCase.execute({ ...input, requesterId: user.id });
    res.status(201).json({ data: expense, requestId: req.requestId });
  };

  list = async (req: Request, res: Response): Promise<void> => {
    const user = this.requireUser(req);
    const query = req.query as unknown as ListExpensesQuery;
    const result = await this.listUseCase.execute({ ...query, callerId: user.id, callerRole: user.role });
    res.status(200).json({ data: result.items, meta: { total: result.total, page: result.page, pageSize: result.pageSize }, requestId: req.requestId });
  };

  summary = async (req: Request, res: Response): Promise<void> => {
    const user = this.requireUser(req);
    const result = await this.summaryUseCase.execute({ callerId: user.id, callerRole: user.role });
    res.status(200).json({ data: result, requestId: req.requestId });
  };

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    const user = this.requireUser(req);
    const { id } = req.params as { id: string };
    const { status } = req.body as UpdateExpenseStatusInput;
    const expense = await this.updateStatusUseCase.execute({ expenseId: id, newStatus: status, callerId: user.id, callerRole: user.role });
    res.status(200).json({ data: expense, requestId: req.requestId });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const user = this.requireUser(req);
    const { id } = req.params as { id: string };
    await this.deleteUseCase.execute({ expenseId: id, callerId: user.id, callerRole: user.role });
    res.status(204).send();
  };
}
