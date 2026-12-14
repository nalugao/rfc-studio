package io.github.nalugao.rfcstudio.folder;

import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import io.github.nalugao.rfcstudio.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/folders")
public class FolderController {

    public record FolderRequest(@NotBlank @Size(max = 120) String name) {
    }

    public record FolderDto(UUID id, String name) {
        static FolderDto from(Folder f) {
            return new FolderDto(f.getId(), f.getName());
        }
    }

    private final FolderRepository folders;

    public FolderController(FolderRepository folders) {
        this.folders = folders;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<FolderDto> list(@AuthenticationPrincipal Jwt jwt) {
        return folders.findByOwnerIdOrderByNameAsc(CurrentUser.id(jwt)).stream().map(FolderDto::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public FolderDto create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody FolderRequest req) {
        return FolderDto.from(folders.save(new Folder(CurrentUser.id(jwt), req.name().trim())));
    }

    @PutMapping("/{id}")
    @Transactional
    public FolderDto rename(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody FolderRequest req) {
        Folder folder = folders.findByIdAndOwnerId(id, CurrentUser.id(jwt))
                .orElseThrow(() -> new ApiException(ApiErrorCode.FOLDER_NOT_FOUND));
        folder.rename(req.name().trim());
        return FolderDto.from(folder);
    }

    /** Exclui a pasta. Os projetos dela continuam existindo, sem pasta (FK com ON DELETE SET NULL). */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        Folder folder = folders.findByIdAndOwnerId(id, CurrentUser.id(jwt))
                .orElseThrow(() -> new ApiException(ApiErrorCode.FOLDER_NOT_FOUND));
        folders.delete(folder);
    }
}
