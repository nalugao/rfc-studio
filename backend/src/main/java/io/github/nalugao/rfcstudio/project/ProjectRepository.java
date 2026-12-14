package io.github.nalugao.rfcstudio.project;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

    /** Lista sem carregar o conteúdo jsonb, que pode ser grande. */
    interface Summary {
        UUID getId();

        String getName();

        UUID getFolderId();

        Long getVersion();

        Instant getUpdatedAt();
    }

    @Query("select p.id as id, p.name as name, p.folderId as folderId, p.version as version, p.updatedAt as updatedAt "
            + "from Project p where p.ownerId = :ownerId order by lower(p.name)")
    List<Summary> findSummaries(UUID ownerId);

    Optional<Project> findByIdAndOwnerId(UUID id, UUID ownerId);
}
