package io.github.nalugao.rfcstudio.auth;

import io.github.nalugao.rfcstudio.auth.AuthDtos.AuthResponse;
import io.github.nalugao.rfcstudio.auth.AuthDtos.LoginRequest;
import io.github.nalugao.rfcstudio.auth.AuthDtos.RegisterRequest;
import io.github.nalugao.rfcstudio.auth.AuthDtos.UserDto;
import io.github.nalugao.rfcstudio.config.AppProperties;
import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import io.github.nalugao.rfcstudio.security.JwtService;
import io.github.nalugao.rfcstudio.user.User;
import io.github.nalugao.rfcstudio.user.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AppProperties props;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, JwtService jwtService, AppProperties props) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.props = props;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        if (!props.registrationEnabled()) {
            throw new ApiException(ApiErrorCode.REGISTRATION_DISABLED);
        }
        String email = normalize(req.email());
        if (users.existsByEmail(email)) {
            throw new ApiException(ApiErrorCode.EMAIL_TAKEN);
        }
        User user = users.save(new User(req.name().trim(), email, passwordEncoder.encode(req.password())));
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest req) {
        User user = users.findByEmail(normalize(req.email()))
                .filter(u -> passwordEncoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> new ApiException(ApiErrorCode.BAD_CREDENTIALS));
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    @Transactional(readOnly = true)
    public UserDto me(UUID userId) {
        return users.findById(userId).map(UserDto::from)
                .orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHENTICATED));
    }

    static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
