package io.github.nalugao.rfcstudio.security;

import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.UUID;

/** Lê o id do usuário logado a partir do token. */
public final class CurrentUser {

    private CurrentUser() {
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
