package io.github.nalugao.rfcstudio.token;

import io.github.nalugao.rfcstudio.security.CurrentUser;
import io.github.nalugao.rfcstudio.token.ApiTokenService.CreatedTokenDto;
import io.github.nalugao.rfcstudio.token.ApiTokenService.TokenDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Tokens de acesso pessoais. Só o login normal (no navegador) gerencia tokens:
 * um token vazado não consegue criar outros nem apagar os existentes.
 */
@RestController
@RequestMapping("/api/tokens")
public class ApiTokenController {

    private final ApiTokenService service;

    public ApiTokenController(ApiTokenService service) {
        this.service = service;
    }

    public record CreateTokenRequest(@NotBlank @Size(max = 80) String name) {
    }

    @GetMapping
    public List<TokenDto> list(@AuthenticationPrincipal Jwt jwt) {
        return service.list(sessionUser(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public CreatedTokenDto create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateTokenRequest req) {
        return service.create(sessionUser(jwt), req.name());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.revoke(sessionUser(jwt), id);
    }

    private static UUID sessionUser(Jwt jwt) {
        return CurrentUser.sessionId(jwt);
    }
}
