package io.github.nalugao.rfcstudio.share;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

/** Link só leitura de um projeto: quem tem o token vê a RFC sem login. */
@Entity
@Table(name = "project_shares")
public class ProjectShare {

    @Id
    @Column(name = "project_id")
    private UUID projectId;

    @Column(nullable = false, unique = true, length = 64)
    private String token;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ProjectShare() {
    }

    public ProjectShare(UUID projectId, String token) {
        this.projectId = projectId;
        this.token = token;
    }

    public UUID getProjectId() {
        return projectId;
    }

    public String getToken() {
        return token;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
