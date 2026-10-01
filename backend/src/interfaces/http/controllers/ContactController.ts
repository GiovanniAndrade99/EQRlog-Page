import { Request, Response } from "express";
import { SubmitContactMessageUseCase } from "@application/use-cases/contact/SubmitContactMessageUseCase";
import { ContactInput } from "@interfaces/http/validators/contact.schema";
import { logger } from "@shared/logging/logger";

export class ContactController {
  constructor(private readonly submitUseCase: SubmitContactMessageUseCase) {}

  submit = async (req: Request, res: Response): Promise<void> => {
    const input = req.body as ContactInput;

    // Honeypot: responde como se tivesse dado certo, sem gravar nada, pra
    // nao dar dica ao bot (mesmo padrao de AuthController.register).
    if (input.website) {
      logger.audit("contact.honeypot_triggered", { ip: req.ip });
      res.status(201).json({ data: null, requestId: req.requestId });
      return;
    }

    await this.submitUseCase.execute({
      kind: input.kind,
      name: input.name,
      email: input.email,
      message: input.message,
      extra: input.extra,
    });
    res.status(201).json({ data: null, requestId: req.requestId });
  };
}
