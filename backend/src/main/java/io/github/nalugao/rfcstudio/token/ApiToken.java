package io.github.nalugao.rfcstudio.token;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.CreationTimestamp;

import java.time.Instant;
import java.util.UUID;

/** Token de acesso pessoal. O valor só é mostrado uma vez; aqui fica o SHA-256 dele. */
@Entity
@Table(name = "api_tokens")
public class ApiToken {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private UUID userId;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    /** Começo do token (ex.: rfcs_Ab12), para a pessoa reconhecer qual é qual. */
    @Column(nullable = false, length = 16)
    private String prefix;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "last_used_at")
    private Instant lastUsedAt;

    protected ApiToken() {
    }

    public ApiToken(UUID userId, String name, String tokenHash, String prefix) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.name = name;
        this.tokenHash = tokenHash;
        this.prefix = prefix;
    }

    public void touch(Instant when) {
        this.lastUsedAt = when;
    }

    public UUID getId() { return id; }

    public UUID getUserId() { return userId; }

    public String getName() { return name; }

    public String getPrefix() { return prefix; }

    public Instant getCreatedAt() { return createdAt; }

    public Instant getLastUsedAt() { return lastUsedAt; }
}
