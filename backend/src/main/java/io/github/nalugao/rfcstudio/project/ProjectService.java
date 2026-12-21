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
import io.github.nalugao.rfcstudio.project.ProjectDtos.VersionDto;
import io.github.nalugao.rfcstudio.project.ProjectDtos.VersionSummaryDto;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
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
    private final ProjectVersionRepository versions;
    /** Uma versão automática no máximo a cada intervalo de edição. */
    private final Duration versionInterval;

    /** Quantas versões automáticas ficam por projeto (as nomeadas não contam). */
    static final int KEEP_AUTO_VERSIONS = 50;

    public ProjectService(ProjectRepository projects, FolderRepository folders, ObjectMapper mapper, AppProperties props,
                          ProjectVersionRepository versions, @Value("${app.version-interval:PT10M}") Duration versionInterval) {
        this.versions = versions;
        this.versionInterval = versionInterval;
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
        String content = serialize(req.content());
        autoVersion(p, content);
        p.update(req.folderId(), req.name().trim(), content);
        return toDto(projects.saveAndFlush(p));
    }

    /* ---------- histórico ---------- */

    /**
     * Antes de gravar uma mudança de conteúdo: se a última versão tem mais que o intervalo, guarda o
     * estado atual (o "antes de eu mexer"). O autosave grava a cada segundo; assim não vira uma versão por tecla.
     */
    private void autoVersion(Project p, String newContent) {
        if (sameContent(p.getContent(), newContent)) return;
        Instant last = versions.lastCreatedAt(p.getId()).orElse(null);
        if (last != null && last.isAfter(Instant.now().minus(versionInterval))) return;
        versions.save(new ProjectVersion(p, null, true));
        versions.pruneAuto(p.getId(), KEEP_AUTO_VERSIONS);
    }

    /** Compara como JSON: o jsonb do Postgres devolve o texto reformatado. */
    private boolean sameContent(String a, String b) {
        try {
            return mapper.readTree(a).equals(mapper.readTree(b));
        } catch (JsonProcessingException e) {
            return false;
        }
    }

    @Transactional(readOnly = true)
    public List<VersionSummaryDto> versions(UUID ownerId, UUID id) {
        find(ownerId, id);
        return versions.findSummaries(id, PageRequest.of(0, 200)).stream()
                .map(v -> new VersionSummaryDto(v.getId(), v.getName(), v.getLabel(), v.isAuto(), v.getCreatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public VersionDto version(UUID ownerId, UUID id, UUID versionId) {
        find(ownerId, id);
        ProjectVersion v = versions.findByIdAndProjectId(versionId, id).orElseThrow(() -> new ApiException(ApiErrorCode.VERSION_NOT_FOUND));
        try {
            return new VersionDto(v.getId(), v.getName(), v.getLabel(), v.isAuto(), v.getCreatedAt(), mapper.readTree(v.getContent()));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Conteúdo inválido na versão " + v.getId(), e);
        }
    }

    /** Versão nomeada do estado salvo agora. */
    @Transactional
    public VersionSummaryDto saveVersion(UUID ownerId, UUID id, String label) {
        Project p = find(ownerId, id);
        String l = label == null || label.isBlank() ? null : label.trim();
        ProjectVersion v = versions.saveAndFlush(new ProjectVersion(p, l == null ? null : l.length() > 120 ? l.substring(0, 120) : l, false));
        return new VersionSummaryDto(v.getId(), v.getName(), v.getLabel(), false, v.getCreatedAt());
    }

    /**
     * Volta o projeto para uma versão. O estado atual vira uma versão antes, então dá para desfazer.
     * Usa a mesma trava otimista da gravação: se outro lugar gravou antes, 409.
     */
    @Transactional
    public ProjectDto restore(UUID ownerId, UUID id, UUID versionId, Long clientVersion) {
        Project p = find(ownerId, id);
        if (!Objects.equals(p.getVersion(), clientVersion)) {
            throw new ApiException(ApiErrorCode.VERSION_CONFLICT, Map.of("currentVersion", p.getVersion()));
        }
        ProjectVersion v = versions.findByIdAndProjectId(versionId, id).orElseThrow(() -> new ApiException(ApiErrorCode.VERSION_NOT_FOUND));
        if (!sameContent(p.getContent(), v.getContent()) || !p.getName().equals(v.getName())) {
            versions.save(new ProjectVersion(p, "Antes de restaurar", false));
        }
        p.update(p.getFolderId(), v.getName(), v.getContent());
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
