-- Link de leitura pública de um projeto. Fica fora de projects para que ligar ou desligar o link
-- não mexa na versão do projeto (e não cause conflito com um editor aberto).
create table project_shares (
    project_id uuid        primary key references projects (id) on delete cascade,
    token      varchar(64) not null unique,
    created_at timestamptz not null default now()
);
