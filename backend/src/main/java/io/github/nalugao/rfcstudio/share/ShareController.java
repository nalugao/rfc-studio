package io.github.nalugao.rfcstudio.share;

import io.github.nalugao.rfcstudio.security.CurrentUser;
import io.github.nalugao.rfcstudio.share.ShareService.PublicProjectDto;
import io.github.nalugao.rfcstudio.share.ShareService.ShareDto;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
public class ShareController {

    private final ShareService service;

    public ShareController(ShareService service) {
        this.service = service;
    }

    @GetMapping("/api/projects/{id}/share")
    public ShareDto get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.get(CurrentUser.id(jwt), id);
    }

    @PostMapping("/api/projects/{id}/share")
    public ShareDto enable(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.enable(CurrentUser.sessionId(jwt), id);
    }

    @DeleteMapping("/api/projects/{id}/share")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void disable(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.disable(CurrentUser.sessionId(jwt), id);
    }

    /** Leitura pública, sem login. Não entra em cache nem em buscadores. */
    @GetMapping("/api/public/projects/{token}")
    public ResponseEntity<PublicProjectDto> read(@PathVariable String token) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex, nofollow")
                .body(service.read(token));
    }
}
