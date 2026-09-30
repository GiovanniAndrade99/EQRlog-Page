-- Retencao de dados: a limpeza periodica apaga sessoes por "expiresAt";
-- sem indice, cada execucao varreria a tabela inteira.
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");
