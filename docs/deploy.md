# Publicar o RFC Studio

O app é um único container Docker (API + frontend) que precisa de um PostgreSQL. Este guia usa **Neon** para o banco e **Render** para o app, ambos com plano gratuito. Planos e limites mudam — confira as páginas de preço antes.

## 1. Banco no Neon

1. Crie uma conta em <https://neon.com> e um projeto (região mais perto dos seus usuários; para o Brasil, `AWS São Paulo` se estiver disponível).
2. Em **Connection details**, copie host, banco, usuário e senha.
3. Monte a URL JDBC (o Spring usa o formato JDBC, não a `postgresql://` que o Neon mostra):

```
DATABASE_URL=jdbc:postgresql://SEU-HOST.neon.tech/neondb?sslmode=require
DATABASE_USERNAME=neondb_owner
DATABASE_PASSWORD=********
```

As tabelas são criadas sozinhas pelo Flyway na primeira subida.

> Por que não o PostgreSQL gratuito do Render? Ele expira 30 dias depois de criado. O do Neon não expira; ele só "dorme" quando ninguém usa e acorda na próxima consulta.

## 2. App no Render

1. Crie uma conta em <https://render.com> e conecte o GitHub.
2. **New → Blueprint** e escolha o repositório `rfc-studio`. O Render lê o `render.yaml`: um Web Service Docker no plano gratuito, com `APP_JWT_SECRET` gerado automaticamente.
3. Preencha `DATABASE_URL`, `DATABASE_USERNAME` e `DATABASE_PASSWORD` com os dados do Neon e confirme.
4. O primeiro build leva alguns minutos (Maven + npm). Quando terminar, abra a URL `https://rfc-studio-xxxx.onrender.com`.

Pontos do plano gratuito do Render:

- O serviço **dorme depois de 15 minutos sem acesso** e leva cerca de um minuto para acordar na próxima visita. O RFC Studio salva tudo no banco, então nada se perde — só a primeira abertura do dia é lenta.
- Memória de 512 MB: a imagem já vem ajustada (`-XX:MaxRAMPercentage=75 -XX:+UseSerialGC`).
- Cada `git push` na `main` faz deploy automático.

## 3. Depois de publicar

- **Só você vai usar?** Crie sua conta e depois mude `APP_REGISTRATION_ENABLED` para `false` no Render: ninguém mais consegue se cadastrar.
- **Domínio próprio:** em *Settings → Custom Domains* no Render.
- **Backup:** o Neon guarda o histórico do banco por um tempo (point-in-time restore); para um backup seu, use `pg_dump` com a URL do Neon. Cada pessoa também pode exportar o JSON de qualquer projeto pela interface.
- **Segredo dos tokens:** se trocar `APP_JWT_SECRET`, todo mundo precisa entrar de novo (os tokens antigos deixam de valer).

## Outras opções

Qualquer lugar que rode um container e tenha PostgreSQL serve: Fly.io, Railway, Koyeb, uma VPS com `docker compose up -d` (o `docker-compose.yml` do repositório já sobe app e banco juntos). Nesse caso, defina `APP_JWT_SECRET` num arquivo `.env` (veja `.env.example`) e coloque um proxy com HTTPS na frente (Caddy ou Nginx).
