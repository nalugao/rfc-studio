package io.github.nalugao.rfcstudio.project;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.nalugao.rfcstudio.config.AppProperties;
import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import io.github.nalugao.rfcstudio.folder.FolderRepository;
import io.github.nalugao.rfcstudio.project.ProjectDtos.CreateProjectRequest;
import io.github.nalugao.rfcstudio.project.ProjectDtos.ProjectDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.ProjectSummaryDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.UpdateProjectRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class ProjectService {

    /** Versão do formato do conteúdo, para migrar documentos antigos no futuro. */
    public static final int CONTENT_SCHEMA_VERSION = 1;

    private final ProjectRepository projects;
    private final FolderRepository folders;
    private final ObjectMapper mapper;
    private final AppProperties props;

    public ProjectService(ProjectRepository projects, FolderRepository folders, ObjectMapper mapper, AppProperties props) {
        this.projects = projects;
        this.folders = folders;
        this.mapper = mapper;
        this.props = props;
    }

    @Transactional(readOnly = true)
    public List<ProjectSummaryDto> list(UUID ownerId) {
        return projects.findSummaries(ownerId).stream()
                .map(s -> new ProjectSummaryDto(s.getId(), s.getName(), s.getFolderId(), s.getVersion(), s.getUpdatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectDto get(UUID ownerId, UUID id) {
        return toDto(find(ownerId, id));
    }

    @Transactional
    public ProjectDto create(UUID ownerId, CreateProjectRequest req) {
        checkFolder(ownerId, req.folderId());
        JsonNode content = req.content() != null ? req.content() : mapper.createObjectNode();
        Project p = new Project(ownerId, req.folderId(), req.name().trim(), serialize(content));
        return toDto(projects.saveAndFlush(p));
    }

    @Transactional
    public ProjectDto update(UUID ownerId, UUID id, UpdateProjectRequest req) {
        Project p = find(ownerId, id);
        if (!Objects.equals(p.getVersion(), req.version())) {
            throw new ApiException(ApiErrorCode.VERSION_CONFLICT, Map.of("currentVersion", p.getVersion()));
        }
        checkFolder(ownerId, req.folderId());
        p.update(req.folderId(), req.name().trim(), serialize(req.content()));
        return toDto(projects.saveAndFlush(p));
    }

    @Transactional
    public void delete(UUID ownerId, UUID id) {
        projects.delete(find(ownerId, id));
    }

    @Transactional
    public ProjectDto duplicate(UUID ownerId, UUID id) {
        Project src = find(ownerId, id);
        Project copy = new Project(ownerId, src.getFolderId(), truncate(src.getName() + " (cópia)"), src.getContent());
        return toDto(projects.saveAndFlush(copy));
    }

    @Transactional
    public ProjectDto createFrom(UUID ownerId, UUID folderId, String name, JsonNode content) {
        checkFolder(ownerId, folderId);
        return toDto(projects.saveAndFlush(new Project(ownerId, folderId, truncate(name), serialize(content))));
    }

    private Project find(UUID ownerId, UUID id) {
        // Projeto de outra pessoa responde igual a inexistente: não revela que o id existe.
        return projects.findByIdAndOwnerId(id, ownerId)
                .orElseThrow(() -> new ApiException(ApiErrorCode.PROJECT_NOT_FOUND));
    }

    private void checkFolder(UUID ownerId, UUID folderId) {
        if (folderId != null && !folders.existsByIdAndOwnerId(folderId, ownerId)) {
            throw new ApiException(ApiErrorCode.FOLDER_NOT_FOUND);
        }
    }

    private String serialize(JsonNode content) {
        if (content == null || !content.isObject()) {
            throw new ApiException(ApiErrorCode.INVALID_REQUEST, Map.of("field", "content", "reason", "precisa ser um objeto JSON"));
        }
        ObjectNode doc = ((ObjectNode) content).deepCopy();
        doc.put("schemaVersion", CONTENT_SCHEMA_VERSION);
        try {
            String json = mapper.writeValueAsString(doc);
            if (json.getBytes(StandardCharsets.UTF_8).length > props.maxProjectBytes()) {
                throw new ApiException(ApiErrorCode.PROJECT_TOO_LARGE, Map.of("maxBytes", props.maxProjectBytes()));
            }
            return json;
        } catch (JsonProcessingException e) {
            throw new ApiException(ApiErrorCode.INVALID_REQUEST);
        }
    }

    private ProjectDto toDto(Project p) {
        try {
            return new ProjectDto(p.getId(), p.getName(), p.getFolderId(), p.getVersion(), p.getCreatedAt(), p.getUpdatedAt(),
                    mapper.readTree(p.getContent()));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Conteúdo inválido no projeto " + p.getId(), e);
        }
    }

    private static String truncate(String name) {
        return name.length() > 200 ? name.substring(0, 200) : name;
    }
}
