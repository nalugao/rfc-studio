package io.github.nalugao.rfcstudio.project;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectVersionRepository extends JpaRepository<ProjectVersion, UUID> {

    /** Lista sem carregar o conteúdo. */
    interface Summary {
        UUID getId();

        String getName();

        String getLabel();

        boolean isAuto();

        Instant getCreatedAt();
    }

    @Query("select v.id as id, v.name as name, v.label as label, v.auto as auto, v.createdAt as createdAt "
            + "from ProjectVersion v where v.projectId = :projectId order by v.createdAt desc")
    List<Summary> findSummaries(UUID projectId, Pageable page);

    @Query("select max(v.createdAt) from ProjectVersion v where v.projectId = :projectId")
    Optional<Instant> lastCreatedAt(UUID projectId);

    Optional<ProjectVersion> findByIdAndProjectId(UUID id, UUID projectId);

    /** Mantém só as {@code keep} versões automáticas mais recentes do projeto. */
    @Modifying
    @Query(value = "delete from project_versions where project_id = :projectId and auto and id not in "
            + "(select id from project_versions where project_id = :projectId and auto order by created_at desc limit :keep)",
            nativeQuery = true)
    int pruneAuto(UUID projectId, int keep);
}
