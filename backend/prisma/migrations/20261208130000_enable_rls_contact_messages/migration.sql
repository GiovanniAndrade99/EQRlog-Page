-- Supabase expoe o schema public via API REST (PostgREST) para as roles
-- anon/authenticated. Sem RLS, qualquer pessoa com a chave anon (publica)
-- conseguiria ler/gravar esta tabela. Com RLS ligada e SEM policies, essas
-- roles ficam sem acesso nenhum; a API do EqrLog conecta como dono da tabela
-- (role postgres), que ignora RLS, e continua funcionando normalmente.
ALTER TABLE "contact_messages" ENABLE ROW LEVEL SECURITY;
