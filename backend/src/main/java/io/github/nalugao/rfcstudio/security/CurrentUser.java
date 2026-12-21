package io.github.nalugao.rfcstudio.security;

import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.UUID;

/** Lê o id do usuário logado a partir do token. */
public final class CurrentUser {

    private CurrentUser() {
    }

    /**
     * Só para o login do navegador: tokens de acesso pessoais (rfcs_…) não fazem ações difíceis de desfazer
     * ou que expõem dados (excluir projeto, criar link público, gerenciar tokens).
     */
    public static UUID sessionId(Jwt jwt) {
        if (jwt != null && jwt.hasClaim("api_token")) throw new ApiException(ApiErrorCode.TOKEN_NOT_ALLOWED);
        return id(jwt);
    }

    public static UUID id(Jwt jwt) {
        if (jwt == null) {
            throw new ApiException(ApiErrorCode.UNAUTHENTICATED);
        }
        try {
            return UUID.fromString(jwt.getSubject());
        } catch (IllegalArgumentException | NullPointerException e) {
            throw new ApiException(ApiErrorCode.UNAUTHENTICATED);
        }
    }
}
