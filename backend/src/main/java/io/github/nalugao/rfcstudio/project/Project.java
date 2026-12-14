package io.github.nalugao.rfcstudio.project;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/**
 * Um projeto. Os metadados (dono, pasta, nome) são colunas; o conteúdo da RFC (contexto, tabelas,
 * endpoints, fluxos e erros) é um documento JSON numa coluna jsonb. Ver docs/adr/0001-conteudo-em-jsonb.md.
 */
@Entity
@Table(name = "projects")
public class Project {

    @Id
    private UUID id;

    @Column(name = "owner_id", nullable = false, updatable = false)
    private UUID ownerId;

    @Column(name = "folder_id")
    private UUID folderId;

    @Column(nullable = false, length = 200)
    private String name;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String content;

    /** Trava otimista: cada gravação incrementa; quem grava com versão velha recebe 409. */
    @Version
    @Column(nullable = false)
    private Long version;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Project() {
    }

    public Project(UUID ownerId, UUID folderId, String name, String content) {
        this.id = UUID.randomUUID();
        this.ownerId = ownerId;
        this.folderId = folderId;
        this.name = name;
        this.content = content;
    }

    public void update(UUID folderId, String name, String content) {
        this.folderId = folderId;
        this.name = name;
        this.content = content;
    }

    public UUID getId() {
        return id;
    }

    public UUID getOwnerId() {
        return ownerId;
    }

    public UUID getFolderId() {
        return folderId;
    }

    public String getName() {
        return name;
    }

    public String getContent() {
        return content;
    }

    public Long getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
