package io.github.nalugao.rfcstudio.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.time.Duration;
import java.util.List;

/**
 * Configurações do RFC Studio, lidas de {@code app.*} no application.yml ou de variáveis de ambiente.
 *
 * @param jwtSecret           segredo HMAC dos tokens (mínimo 32 caracteres) — APP_JWT_SECRET
 * @param jwtTtl              validade do token de acesso — APP_JWT_TTL
 * @param registrationEnabled permite criar contas novas — APP_REGISTRATION_ENABLED
 * @param maxProjectBytes     tamanho máximo do conteúdo de um projeto, em bytes — APP_MAX_PROJECT_BYTES
 * @param corsOrigins         origens extras liberadas no CORS (só para desenvolvimento) — APP_CORS_ORIGINS
 */
@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @NotBlank String jwtSecret,
        @NotNull Duration jwtTtl,
        boolean registrationEnabled,
        @Min(1024) int maxProjectBytes,
        List<String> corsOrigins
) {
    public AppProperties {
        if (corsOrigins == null) {
            corsOrigins = List.of();
        }
    }
}
