-- ARQUIVO DESCONTINUADO.
--
-- O seed SQL antigo inseria usuários, livros, avaliações e citações diretamente,
-- ignorando os serviços e as regras atuais de cadastro, fingerprints, prateleiras,
-- capacidade física e desbloqueios.
--
-- O fluxo oficial de demonstração é:
--   1. Configure DEMO_PASSWORD em backend/.env (8 a 128 caracteres).
--   2. Confirme que DATABASE_URL/PG* aponta para um banco local descartável.
--   3. Na raiz do monorepositório, execute: npm run db:demo
--
-- Este erro é intencional para impedir que o arquivo legado pareça executar
-- um seed válido sem criar os dados compatíveis com o schema atual.

DO $seed_descontinuado$
BEGIN
  RAISE EXCEPTION
    'backend/seed.sql foi descontinuado. Configure DEMO_PASSWORD e execute npm run db:demo na raiz do projeto.';
END;
$seed_descontinuado$;
