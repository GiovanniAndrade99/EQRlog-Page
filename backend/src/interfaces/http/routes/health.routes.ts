import { Router } from "express";
import { HealthController } from "@interfaces/http/controllers/HealthController";
import { asyncHandler } from "@interfaces/http/utils/asyncHandler";
import { metricsAuthMiddleware } from "@interfaces/http/middlewares/metricsAuth.middleware";

export function healthRoutes(controller: HealthController): Router {
  const router = Router();

  router.get("/live", controller.live);
  router.get("/ready", asyncHandler(controller.ready));
  router.get("/metrics", metricsAuthMiddleware, asyncHandler(controller.metrics));

  return router;
}
