import { Router } from "express";
import { Container } from "@shared/container";
import { healthRoutes } from "@interfaces/http/routes/health.routes";
import { contactRoutes } from "@interfaces/http/routes/contact.routes";

export function buildRouter(container: Container): { api: Router; health: Router } {
  const api = Router();
  api.use("/contact", contactRoutes(container.contactController));

  const health = healthRoutes(container.healthController);

  return { api, health };
}
