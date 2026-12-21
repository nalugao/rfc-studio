-- Histórico de versões. Automáticas: o estado de antes quando a pessoa volta a editar depois de um
-- intervalo (as 50 mais recentes ficam). Nomeadas: salvas de propósito, não são apagadas.
create table project_versions (
    id         uuid primary key,
    project_id uuid         not null references projects (id) on delete cascade,
    name       varchar(200) not null,
    content    jsonb        not null,
    label      varchar(120),
    auto       boolean      not null,
    created_at timestamptz  not null default now()
);

create index idx_project_versions_project on project_versions (project_id, created_at desc);
