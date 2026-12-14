# Segurança

Encontrou uma falha de segurança? Não abra uma issue pública. Use a aba **Security → Report a vulnerability** deste repositório no GitHub (relato privado) e descreva como reproduzir.

O que já está no desenho:

- Senhas guardadas com BCrypt; tokens JWT assinados com HS256 e segredo configurável (`APP_JWT_SECRET`).
- Toda consulta filtra pelo dono; projeto de outra conta responde como inexistente (404).
- Limite de tamanho por projeto (`APP_MAX_PROJECT_BYTES`).

Limitações conhecidas desta versão: ainda não há limite de tentativas de login, e o token fica no `localStorage` do navegador (o React escapa todo o conteúdo exibido, o que reduz o risco de XSS, mas não o elimina).
