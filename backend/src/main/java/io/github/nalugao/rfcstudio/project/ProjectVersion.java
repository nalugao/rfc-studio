package io.github.nalugao.rfcstudio.project;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.UUID;

/** Uma foto do projeto (nome + conteúdo) num momento. */
@Entity
@Table(name = "project_versions")
public class ProjectVersion {

    @Id
    private UUID id;

    @Column(name = "project_id", nullable = false, updatable = false)
    private UUID projectId;

    @Column(nullable = false, length = 200)
    private String name;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private String content;

    @Column(length = 120)
    private String label;

    @Column(nullable = false)
    private boolean auto;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ProjectVersion() {
    }

    public ProjectVersion(Project p, String label, boolean auto) {
        this.id = UUID.randomUUID();
        this.projectId = p.getId();
        this.name = p.getName();
        this.content = p.getContent();
        this.label = label;
        this.auto = auto;
    }

    public UUID getId() {
        return id;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public String getName() {
        return name;
    }

    public String getContent() {
        return content;
    }

    public String getLabel() {
        return label;
    }

    public boolean isAuto() {
        return auto;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
