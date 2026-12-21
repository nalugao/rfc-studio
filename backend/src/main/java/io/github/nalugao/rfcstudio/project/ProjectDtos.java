package io.github.nalugao.rfcstudio.project;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class ProjectDtos {

    private ProjectDtos() {
    }

    /** Criação. Sem content, o projeto começa vazio. */
    public record CreateProjectRequest(
            @NotBlank @Size(max = 200) String name,
            UUID folderId,
            JsonNode content) {
    }

    /**
     * Gravação completa. {@code version} é a versão que o cliente leu; se outro lugar gravou antes,
     * a resposta é 409 RS000202 com a versão atual.
     */
    public record UpdateProjectRequest(
            @NotBlank @Size(max = 200) String name,
            UUID folderId,
            @NotNull JsonNode content,
            @NotNull Long version) {
    }

    public record FromTemplateRequest(UUID folderId) {
    }

    public record VersionSummaryDto(UUID id, String name, String label, boolean auto, Instant createdAt) {
    }

    public record VersionDto(UUID id, String name, String label, boolean auto, Instant createdAt, JsonNode content) {
    }

    public record SaveVersionRequest(@Size(max = 120) String label) {
    }

    public record RestoreRequest(@NotNull Long version) {
    }

    public record ProjectSummaryDto(UUID id, String name, UUID folderId, Long version, Instant updatedAt) {
    }

    public record ProjectDto(UUID id, String name, UUID folderId, Long version, Instant createdAt, Instant updatedAt,
                             JsonNode content) {
    }
}
