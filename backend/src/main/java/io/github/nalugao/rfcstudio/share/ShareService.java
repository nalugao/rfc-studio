package io.github.nalugao.rfcstudio.share;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import io.github.nalugao.rfcstudio.project.Project;
import io.github.nalugao.rfcstudio.project.ProjectRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class ShareService {

    /** 24 bytes aleatórios = 192 bits, em base64url sem padding (32 caracteres). */
    private static final int TOKEN_BYTES = 24;
    private static final Pattern TOKEN_FORMAT = Pattern.compile("^[A-Za-z0-9_-]{20,64}$");

    private final ProjectShareRepository shares;
    private final ProjectRepository projects;
    private final ObjectMapper mapper;
    private final SecureRandom random = new SecureRandom();

    public ShareService(ProjectShareRepository shares, ProjectRepository projects, ObjectMapper mapper) {
        this.shares = shares;
        this.projects = projects;
        this.mapper = mapper;
    }

    public record ShareDto(String token, Instant createdAt) {
    }

    public record PublicProjectDto(String name, Instant updatedAt, JsonNode content) {
    }

    @Transactional(readOnly = true)
    public ShareDto get(UUID ownerId, UUID projectId) {
        owned(ownerId, projectId);
        return shares.findById(projectId).map(s -> new ShareDto(s.getToken(), s.getCreatedAt())).orElse(new ShareDto(null, null));
    }

    /** Liga o link. Se já estiver ligado, devolve o mesmo (dá para copiar de novo sem invalidar). */
    @Transactional
    public ShareDto enable(UUID ownerId, UUID projectId) {
        owned(ownerId, projectId);
        ProjectShare s = shares.findById(projectId).orElseGet(() -> shares.saveAndFlush(new ProjectShare(projectId, newToken())));
        return new ShareDto(s.getToken(), s.getCreatedAt());
    }

    /** Desliga o link: o token antigo para de funcionar na hora. Ligar de novo gera outro. */
    @Transactional
    public void disable(UUID ownerId, UUID projectId) {
        owned(ownerId, projectId);
        shares.deleteById(projectId);
    }

    @Transactional(readOnly = true)
    public PublicProjectDto read(String token) {
        if (token == null || !TOKEN_FORMAT.matcher(token).matches()) throw new ApiException(ApiErrorCode.SHARE_NOT_FOUND);
        ProjectShare s = shares.findByToken(token).orElseThrow(() -> new ApiException(ApiErrorCode.SHARE_NOT_FOUND));
        Project p = projects.findById(s.getProjectId()).orElseThrow(() -> new ApiException(ApiErrorCode.SHARE_NOT_FOUND));
        try {
            return new PublicProjectDto(p.getName(), p.getUpdatedAt(), mapper.readTree(p.getContent()));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Conteúdo inválido no projeto " + p.getId(), e);
        }
    }

    private void owned(UUID ownerId, UUID projectId) {
        if (projects.findByIdAndOwnerId(projectId, ownerId).isEmpty()) throw new ApiException(ApiErrorCode.PROJECT_NOT_FOUND);
    }

    private String newToken() {
        byte[] b = new byte[TOKEN_BYTES];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}
