import { Router, RequestHandler } from "express";
import { AuthController } from "@interfaces/http/controllers/AuthController";
import { validate } from "@interfaces/http/middlewares/validate.middleware";
import { loginSchema, registerSchema } from "@interfaces/http/validators/auth.schema";
import { authRateLimiter, registerRateLimiter } from "@interfaces/http/middlewares/rateLimiter.middleware";
import { recaptchaMiddleware } from "@interfaces/http/middlewares/recaptcha.middleware";
import { asyncHandler } from "@interfaces/http/utils/asyncHandler";

export function authRoutes(controller: AuthController, authMiddleware: RequestHandler): Router {
  const router = Router();

  router.post("/register", registerRateLimiter, validate({ body: registerSchema }), recaptchaMiddleware("register"), asyncHandler(controller.register));
  router.post("/login", authRateLimiter, validate({ body: loginSchema }), recaptchaMiddleware("login"), asyncHandler(controller.login));
  router.post("/refresh", authRateLimiter, asyncHandler(controller.refresh));
  router.post("/logout", asyncHandler(controller.logout));
  router.get("/me", authMiddleware, asyncHandler(controller.me));

  return router;
}
