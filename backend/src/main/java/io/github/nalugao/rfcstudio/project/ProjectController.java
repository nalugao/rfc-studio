package io.github.nalugao.rfcstudio.project;

import io.github.nalugao.rfcstudio.project.ProjectDtos.CreateProjectRequest;
import io.github.nalugao.rfcstudio.project.ProjectDtos.FromTemplateRequest;
import io.github.nalugao.rfcstudio.project.ProjectDtos.ProjectDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.ProjectSummaryDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.UpdateProjectRequest;
import io.github.nalugao.rfcstudio.security.CurrentUser;
import io.github.nalugao.rfcstudio.template.TemplateCatalog;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService service;
    private final TemplateCatalog templates;

    public ProjectController(ProjectService service, TemplateCatalog templates) {
        this.service = service;
        this.templates = templates;
    }

    @GetMapping
    public List<ProjectSummaryDto> list(@AuthenticationPrincipal Jwt jwt) {
        return service.list(CurrentUser.id(jwt));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreateProjectRequest req) {
        return service.create(CurrentUser.id(jwt), req);
    }

    @GetMapping("/{id}")
    public ProjectDto get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.get(CurrentUser.id(jwt), id);
    }

    @PutMapping("/{id}")
    public ProjectDto update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody UpdateProjectRequest req) {
        return service.update(CurrentUser.id(jwt), id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        service.delete(CurrentUser.sessionId(jwt), id);
    }

    @PostMapping("/{id}/duplicate")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto duplicate(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return service.duplicate(CurrentUser.id(jwt), id);
    }

    @PostMapping("/from-template/{key}")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjectDto fromTemplate(@AuthenticationPrincipal Jwt jwt, @PathVariable String key,
                                   @RequestBody(required = false) FromTemplateRequest req) {
        TemplateCatalog.Template t = templates.get(key);
        return service.createFrom(CurrentUser.id(jwt), req != null ? req.folderId() : null, t.name(), t.content());
    }
}
