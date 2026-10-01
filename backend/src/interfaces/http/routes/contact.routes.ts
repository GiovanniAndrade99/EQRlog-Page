import { Router } from "express";
import { ContactController } from "@interfaces/http/controllers/ContactController";
import { validate } from "@interfaces/http/middlewares/validate.middleware";
import { contactSchema } from "@interfaces/http/validators/contact.schema";
import { contactRateLimiter } from "@interfaces/http/middlewares/rateLimiter.middleware";
import { recaptchaMiddleware } from "@interfaces/http/middlewares/recaptcha.middleware";
import { asyncHandler } from "@interfaces/http/utils/asyncHandler";

export function contactRoutes(controller: ContactController): Router {
  const router = Router();
  router.post("/", contactRateLimiter, validate({ body: contactSchema }), recaptchaMiddleware("contact"), asyncHandler(controller.submit));
  return router;
}
