-- Usuários, pastas e projetos. O conteúdo da RFC de cada projeto fica em projects.content (jsonb).

create table users (
    id            uuid primary key,
    name          varchar(120) not null,
    email         varchar(255) not null unique,
    password_hash varchar(100) not null,
    created_at    timestamptz  not null default now()
);

create table folders (
    id         uuid primary key,
    owner_id   uuid         not null references users (id) on delete cascade,
    name       varchar(120) not null,
    created_at timestamptz  not null default now()
);

create index idx_folders_owner on folders (owner_id);

create table projects (
    id         uuid primary key,
    owner_id   uuid         not null references users (id) on delete cascade,
    -- Excluir a pasta não apaga o projeto: ele só fica sem pasta.
    folder_id  uuid         references folders (id) on delete set null,
    name       varchar(200) not null,
    content    jsonb        not null,
    version    bigint       not null default 0,
    created_at timestamptz  not null default now(),
    updated_at timestamptz  not null default now(),
    constraint ck_projects_content_object check (jsonb_typeof(content) = 'object')
);

create index idx_projects_owner on projects (owner_id);
create index idx_projects_folder on projects (folder_id);
