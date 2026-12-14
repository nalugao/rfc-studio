package io.github.nalugao.rfcstudio.auth;

import io.github.nalugao.rfcstudio.user.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record RegisterRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 255) String email,
            @NotBlank @Size(min = 8, max = 72, message = "a senha precisa ter de 8 a 72 caracteres") String password) {
    }

    public record LoginRequest(@NotBlank String email, @NotBlank String password) {
    }

    public record UserDto(UUID id, String name, String email) {
        public static UserDto from(User u) {
            return new UserDto(u.getId(), u.getName(), u.getEmail());
        }
    }

    public record AuthResponse(String token, UserDto user) {
    }
}
