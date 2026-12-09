declare global {
  namespace Express {
    interface Request {
      /** UUID unico desta requisicao, gerado (ou reaproveitado do header x-request-id) pelo requestId.middleware. */
      requestId: string;
    }
  }
}

export {};
