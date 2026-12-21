package io.github.nalugao.rfcstudio.token;

import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;

import java.time.Instant;

/**
 * Aceita no mesmo cabeçalho Bearer tanto o JWT do login quanto um token de acesso pessoal (rfcs_…).
 * O token pessoal vira um Jwt "sintético" com o mesmo subject (id do usuário), então as rotas não mudam.
 */
public class ApiTokenDecoder implements JwtDecoder {

    /** Claim presente quando a requisição veio de um token pessoal. */
    public static final String TOKEN_CLAIM = "api_token";

    private final JwtDecoder jwt;
    private final ApiTokenService tokens;

    public ApiTokenDecoder(JwtDecoder jwt, ApiTokenService tokens) {
        this.jwt = jwt;
        this.tokens = tokens;
    }

    @Override
    public Jwt decode(String token) throws JwtException {
        if (token == null || !token.startsWith(ApiTokenService.PREFIX)) return jwt.decode(token);
        ApiToken t = tokens.authenticate(token).orElseThrow(() -> new BadJwtException("Token de acesso inválido"));
        Instant now = Instant.now();
        return Jwt.withTokenValue(token)
                .header("typ", "api-token")
                .subject(t.getUserId().toString())
                .claim(TOKEN_CLAIM, t.getId().toString())
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
    }
}
