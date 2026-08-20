import { Router } from "express";
import { Container } from "@shared/container";
import { authRoutes } from "@interfaces/http/routes/auth.routes";
import { expenseRoutes } from "@interfaces/http/routes/expense.routes";
import { healthRoutes } from "@interfaces/http/routes/health.routes";

export function buildRouter(container: Container): { api: Router; health: Router } {
  const api = Router();
  api.use("/auth", authRoutes(container.authController, container.authMiddleware));
  api.use("/expenses", expenseRoutes(container.expenseController, container.authMiddleware));

  const health = healthRoutes(container.healthController);

  return { api, health };
}
