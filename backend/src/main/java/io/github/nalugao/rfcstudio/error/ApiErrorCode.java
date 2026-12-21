package io.github.nalugao.rfcstudio.error;

import org.springframework.http.HttpStatus;

/**
 * Catálogo de erros da API. Cada código aparece no corpo da resposta como {@code {"code": "...", "message": "..."}}.
 * O mesmo catálogo está documentado em docs/rfc.md.
 */
public enum ApiErrorCode {

    INVALID_REQUEST("RS000001", HttpStatus.BAD_REQUEST, "Corpo ou parâmetro fora do formato"),
    UNAUTHENTICATED("RS000002", HttpStatus.UNAUTHORIZED, "Faça login para continuar"),
    BAD_CREDENTIALS("RS000003", HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos"),
    EMAIL_TAKEN("RS000004", HttpStatus.CONFLICT, "Este e-mail já tem uma conta"),
    REGISTRATION_DISABLED("RS000005", HttpStatus.FORBIDDEN, "O cadastro de novas contas está desativado nesta instalação"),
    TOKEN_NOT_ALLOWED("RS000006", HttpStatus.FORBIDDEN, "Esta ação não é permitida com token de acesso: use o login no navegador"),
    TOKEN_NOT_FOUND("RS000007", HttpStatus.NOT_FOUND, "Token inexistente"),
    FOLDER_NOT_FOUND("RS000101", HttpStatus.NOT_FOUND, "Pasta inexistente"),
    PROJECT_NOT_FOUND("RS000201", HttpStatus.NOT_FOUND, "Projeto inexistente"),
    VERSION_CONFLICT("RS000202", HttpStatus.CONFLICT, "O projeto foi alterado em outro lugar"),
    PROJECT_TOO_LARGE("RS000203", HttpStatus.PAYLOAD_TOO_LARGE, "O projeto passou do tamanho máximo"),
    SHARE_NOT_FOUND("RS000204", HttpStatus.NOT_FOUND, "Link inexistente ou desligado"),
    VERSION_NOT_FOUND("RS000205", HttpStatus.NOT_FOUND, "Versão inexistente"),
    TEMPLATE_NOT_FOUND("RS000301", HttpStatus.NOT_FOUND, "Modelo inexistente"),
    UNEXPECTED("RS000999", HttpStatus.INTERNAL_SERVER_ERROR, "Erro inesperado");

    private final String code;
    private final HttpStatus status;
    private final String message;

    ApiErrorCode(String code, HttpStatus status, String message) {
        this.code = code;
        this.status = status;
        this.message = message;
    }

    public String code() {
        return code;
    }

    public HttpStatus status() {
        return status;
    }

    public String message() {
        return message;
    }
}
