-- ローカルの Postgres で Supabase の環境をまねるための最小限の土台（テスト専用）
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
grant usage on schema public to anon, authenticated, service_role;
-- 以前からある Supabase プロジェクトと同じく、新しいテーブルに自動で権限が付く状態で試す
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
