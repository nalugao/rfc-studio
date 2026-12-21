package io.github.nalugao.rfcstudio.project;

import io.github.nalugao.rfcstudio.project.ProjectDtos.ProjectDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.RestoreRequest;
import io.github.nalugao.rfcstudio.project.ProjectDtos.SaveVersionRequest;
import io.github.nalugao.rfcstudio.project.ProjectDtos.VersionDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.VersionSummaryDto;
import io.github.nalugao.rfcstudio.security.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Histórico de versões de um projeto. */
@RestController
@RequestMapping("/api/projects/{id}/versions")
public class ProjectVersionController {

    private final ProjectService service;

    public ProjectVersionController(ProjectService service) {
        this.service = service;
    }

    @GetMapping
    public List<VersionSummaryDto> list(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.versions(CurrentUser.id(jwt), id);
    }

    @GetMapping("/{versionId}")
    public VersionDto get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID versionId) {
        return service.version(CurrentUser.id(jwt), id, versionId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public VersionSummaryDto save(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody(required = false) SaveVersionRequest req) {
        return service.saveVersion(CurrentUser.id(jwt), id, req != null ? req.label() : null);
    }

    @PostMapping("/{versionId}/restore")
    public ProjectDto restore(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID versionId, @Valid @RequestBody RestoreRequest req) {
        return service.restore(CurrentUser.id(jwt), id, versionId, req.version());
    }
}
