-- Tokens de acesso pessoais (para o servidor MCP e scripts). Só o hash fica no banco.
create table api_tokens (
    id           uuid primary key,
    user_id      uuid         not null references users (id) on delete cascade,
    name         varchar(80)  not null,
    token_hash   varchar(64)  not null unique,
    prefix       varchar(16)  not null,
    created_at   timestamptz  not null default now(),
    last_used_at timestamptz
);

create index idx_api_tokens_user on api_tokens (user_id);
