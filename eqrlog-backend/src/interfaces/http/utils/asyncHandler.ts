import { NextFunction, Request, Response } from "express";

type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>;

/**
 * Envolve um handler assincrono para encaminhar qualquer rejeicao de Promise
 * ao errorHandler central via next(err) — sem isso, erros assincronos em
 * Express 4 derrubam o processo silenciosamente ou travam a requisicao.
 */
export function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
}
