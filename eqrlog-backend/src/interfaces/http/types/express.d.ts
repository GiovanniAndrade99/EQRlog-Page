import { Role } from "@domain/entities/User";

declare global {
  namespace Express {
    interface Request {
      /** UUID unico desta requisicao, gerado (ou reaproveitado do header x-request-id) pelo requestId.middleware. */
      requestId: string;
      /** Preenchido pelo auth.middleware apos validar o access token. */
      user?: {
        id: string;
        role: Role;
        email: string;
      };
    }
  }
}

export {};
