-- Remove auth (users, refresh_tokens) e despesas (expenses): o site so usa
-- o formulario de contato/carreiras. DESTRUTIVO: apaga essas tabelas e os dados.
DROP TABLE IF EXISTS "expenses";
DROP TABLE IF EXISTS "refresh_tokens";
DROP TABLE IF EXISTS "users";
DROP TYPE IF EXISTS "ExpenseStatus";
DROP TYPE IF EXISTS "ExpenseCategory";
DROP TYPE IF EXISTS "Role";
