package io.github.nalugao.rfcstudio.web;

import io.github.nalugao.rfcstudio.config.AppProperties;
import org.springframework.boot.info.BuildProperties;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Configuração pública que o frontend lê antes do login. */
@RestController
public class ConfigController {

    public record PublicConfig(boolean registrationEnabled, String version) {
    }

    private final AppProperties props;
    private final ObjectProvider<BuildProperties> build;

    public ConfigController(AppProperties props, ObjectProvider<BuildProperties> build) {
        this.props = props;
        this.build = build;
    }

    @GetMapping("/api/config")
    public PublicConfig config() {
        BuildProperties b = build.getIfAvailable();
        return new PublicConfig(props.registrationEnabled(), b != null ? b.getVersion() : "dev");
    }
}
