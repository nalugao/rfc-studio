package io.github.nalugao.rfcstudio.share;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ProjectShareRepository extends JpaRepository<ProjectShare, UUID> {

    Optional<ProjectShare> findByToken(String token);
}
