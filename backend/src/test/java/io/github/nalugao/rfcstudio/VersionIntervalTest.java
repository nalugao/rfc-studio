package io.github.nalugao.rfcstudio;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Com o intervalo padrão (10 min), uma sessão de edição gera uma versão automática só. */
class VersionIntervalTest extends ApiTestBase {

    @Test
    void autosaveNaoViraUmaVersaoPorGravacao() throws Exception {
        String t = register("Natalia", "natalia@exemplo.com");
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Reservas");
        req.put("content", Map.of("rfc", Map.of("problem", "v0")));
        JsonNode p = read(mvc.perform(auth(post("/api/projects"), t).content(body(req))).andExpect(status().isCreated()));
        String id = p.get("id").asText();
        long version = p.get("version").asLong();
        for (int i = 1; i <= 5; i++) {
            req.put("content", Map.of("rfc", Map.of("problem", "v" + i)));
            req.put("version", version);
            version = read(mvc.perform(auth(put("/api/projects/" + id), t).content(body(req))).andExpect(status().isOk())).get("version").asLong();
        }
        JsonNode l = read(mvc.perform(auth(get("/api/projects/" + id + "/versions"), t)).andExpect(status().isOk()));
        assertThat(l).hasSize(1);
        JsonNode v = read(mvc.perform(auth(get("/api/projects/" + id + "/versions/" + l.get(0).get("id").asText()), t)));
        assertThat(v.at("/content/rfc/problem").asText()).as("guarda o estado de antes da sessão").isEqualTo("v0");
    }
}
