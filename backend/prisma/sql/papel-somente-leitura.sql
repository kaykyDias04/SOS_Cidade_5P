-- Papel do PostgreSQL usado pelo assistente de IA e pelo servidor MCP.
-- Rode uma vez no console SQL do Neon, como dono do banco, depois das migrations,
-- trocando a senha. Informe a URL desse papel em AI_DATABASE_URL (backend e MCP).
CREATE ROLE sos_ia_leitura LOGIN PASSWORD 'TROQUE_ESTA_SENHA';

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM sos_ia_leitura;
GRANT USAGE ON SCHEMA public TO sos_ia_leitura;
GRANT SELECT ON public.clima_historico, public.vw_denuncias_clima TO sos_ia_leitura;

ALTER ROLE sos_ia_leitura SET default_transaction_read_only = on;
ALTER ROLE sos_ia_leitura SET statement_timeout = '5s';
