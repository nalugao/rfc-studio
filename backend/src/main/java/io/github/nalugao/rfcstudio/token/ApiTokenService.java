package io.github.nalugao.rfcstudio.token;

import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class ApiTokenService {

    /** Prefixo fixo: identifica o tipo de token (e ajuda ferramentas de detecção de segredos). */
    public static final String PREFIX = "rfcs_";
    static final int MAX_TOKENS_PER_USER = 20;
    private static final Duration TOUCH_EVERY = Duration.ofMinutes(1);

    private final ApiTokenRepository tokens;
    private final SecureRandom random = new SecureRandom();

    public ApiTokenService(ApiTokenRepository tokens) {
        this.tokens = tokens;
    }

    public record TokenDto(UUID id, String name, String prefix, Instant createdAt, Instant lastUsedAt) {
    }

    /** Resposta da criação: a única vez em que o valor do token aparece. */
    public record CreatedTokenDto(UUID id, String name, String prefix, Instant createdAt, String token) {
    }

    @Transactional
    public CreatedTokenDto create(UUID userId, String name) {
        if (tokens.countByUserId(userId) >= MAX_TOKENS_PER_USER) {
            throw new ApiException(ApiErrorCode.INVALID_REQUEST, Map.of("reason", "limite de " + MAX_TOKENS_PER_USER + " tokens; apague um antes"));
        }
        byte[] b = new byte[32];
        random.nextBytes(b);
        String value = PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        ApiToken t = tokens.saveAndFlush(new ApiToken(userId, name.trim(), sha256(value), value.substring(0, PREFIX.length() + 4)));
        return new CreatedTokenDto(t.getId(), t.getName(), t.getPrefix(), t.getCreatedAt(), value);
    }

    @Transactional(readOnly = true)
    public List<TokenDto> list(UUID userId) {
        return tokens.findByUserIdOrderByCreatedAtDesc(userId).stream()
                .map(t -> new TokenDto(t.getId(), t.getName(), t.getPrefix(), t.getCreatedAt(), t.getLastUsedAt()))
                .toList();
    }

    @Transactional
    public void revoke(UUID userId, UUID id) {
        ApiToken t = tokens.findByIdAndUserId(id, userId).orElseThrow(() -> new ApiException(ApiErrorCode.TOKEN_NOT_FOUND));
        tokens.delete(t);
    }

    /** Valida um token recebido no cabeçalho. Devolve o token (com o dono) ou vazio. */
    @Transactional
    public Optional<ApiToken> authenticate(String value) {
        if (value == null || !value.startsWith(PREFIX) || value.length() > 100) return Optional.empty();
        Optional<ApiToken> t = tokens.findByTokenHash(sha256(value));
        t.ifPresent(tok -> {
            Instant now = Instant.now();
            if (tok.getLastUsedAt() == null || tok.getLastUsedAt().isBefore(now.minus(TOUCH_EVERY))) tok.touch(now);
        });
        return t;
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
