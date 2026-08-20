import { Router, RequestHandler } from "express";
import { ExpenseController } from "@interfaces/http/controllers/ExpenseController";
import { validate } from "@interfaces/http/middlewares/validate.middleware";
import {
  createExpenseSchema,
  expenseIdParamSchema,
  listExpensesQuerySchema,
  updateExpenseStatusSchema,
} from "@interfaces/http/validators/expense.schema";
import { requireRole } from "@interfaces/http/middlewares/auth.middleware";
import { asyncHandler } from "@interfaces/http/utils/asyncHandler";

export function expenseRoutes(controller: ExpenseController, authMiddleware: RequestHandler): Router {
  const router = Router();

  router.use(authMiddleware); // toda rota de despesas exige autenticacao

  router.post("/", validate({ body: createExpenseSchema }), asyncHandler(controller.create));
  router.get("/", validate({ query: listExpensesQuerySchema }), asyncHandler(controller.list));
  router.get("/summary", asyncHandler(controller.summary));
  router.patch(
    "/:id/status",
    requireRole("ADMIN", "MANAGER"),
    validate({ params: expenseIdParamSchema, body: updateExpenseStatusSchema }),
    asyncHandler(controller.updateStatus),
  );
  router.delete("/:id", validate({ params: expenseIdParamSchema }), asyncHandler(controller.remove));

  return router;
}
