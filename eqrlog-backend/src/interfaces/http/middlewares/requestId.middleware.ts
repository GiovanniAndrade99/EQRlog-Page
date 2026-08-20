import { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { requestContext } from "@shared/logging/requestContext";

const REQUEST_ID_HEADER = "x-request-id";
// evita que um cliente mal-intencionado injete um valor absurdo/gigante como requestId
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Todo request ganha um requestId UNICO — reaproveitado do header
 * `x-request-id` (se um cliente/gateway upstream ja gerou um UUID valido,
 * para rastreabilidade ponta-a-ponta) ou gerado aqui. O valor:
 *   1. fica disponivel em req.requestId,
 *   2. e propagado a toda a call chain via AsyncLocalStorage (requestContext),
 *   3. volta no header de resposta,
 *   4. aparece em toda linha de log e em todo corpo de erro desta requisicao.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = incoming && UUID_REGEX.test(incoming) ? incoming : randomUUID();

  req.requestId = requestId;
  res.setHeader(REQUEST_ID_HEADER, requestId);

  requestContext.run({ requestId, route: `${req.method} ${req.path}` }, () => next());
}
