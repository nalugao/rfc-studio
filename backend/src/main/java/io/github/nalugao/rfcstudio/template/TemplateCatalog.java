package io.github.nalugao.rfcstudio.template;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.nalugao.rfcstudio.error.ApiErrorCode;
import io.github.nalugao.rfcstudio.error.ApiException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Modelos de projeto que vêm com a aplicação (src/main/resources/rfc-templates).
 * Para adicionar um: crie o JSON e registre em index.json.
 */
@RestController
public class TemplateCatalog {

    public record Template(String key, String name, String description, JsonNode content) {
    }

    public record TemplateInfo(String key, String name, String description) {
    }

    private final Map<String, Template> byKey = new LinkedHashMap<>();

    public TemplateCatalog(ObjectMapper mapper) {
        try (InputStream idx = new ClassPathResource("rfc-templates/index.json").getInputStream()) {
            for (JsonNode entry : mapper.readTree(idx)) {
                String key = entry.get("key").asText();
                try (InputStream file = new ClassPathResource("rfc-templates/" + entry.get("file").asText()).getInputStream()) {
                    byKey.put(key, new Template(key, entry.get("name").asText(), entry.path("description").asText(""),
                            mapper.readTree(file)));
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Não consegui carregar os modelos de projeto", e);
        }
    }

    @GetMapping("/api/templates")
    public List<TemplateInfo> list() {
        return byKey.values().stream().map(t -> new TemplateInfo(t.key(), t.name(), t.description())).toList();
    }

    public Template get(String key) {
        Template t = byKey.get(key);
        if (t == null) {
            throw new ApiException(ApiErrorCode.TEMPLATE_NOT_FOUND);
        }
        return t;
    }
}
