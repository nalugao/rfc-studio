package io.github.nalugao.rfcstudio;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Com intervalo zero, toda gravação que muda o conteúdo guarda o estado anterior. */
@TestPropertySource(properties = "app.version-interval=0s")
class VersionApiTest extends ApiTestBase {

    private String natalia;
    private String outra;
    private String id;
    private long version;

    @BeforeEach
    void projeto() throws Exception {
        natalia = register("Natalia", "natalia@exemplo.com");
        outra = register("Outra Pessoa", "outra@exemplo.com");
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Reservas");
        req.put("content", Map.of("rfc", Map.of("problem", "v0")));
        JsonNode p = read(mvc.perform(auth(post("/api/projects"), natalia).content(body(req))).andExpect(status().isCreated()));
        id = p.get("id").asText();
        version = p.get("version").asLong();
    }

    private JsonNode gravar(String problem) throws Exception {
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Reservas");
        req.put("content", Map.of("rfc", Map.of("problem", problem)));
        req.put("version", version);
        JsonNode p = read(mvc.perform(auth(put("/api/projects/" + id), natalia).content(body(req))).andExpect(status().isOk()));
        version = p.get("version").asLong();
        return p;
    }

    private JsonNode lista() throws Exception {
        return read(mvc.perform(auth(get("/api/projects/" + id + "/versions"), natalia)).andExpect(status().isOk()));
    }

    @Test
    void guardaOEstadoAnteriorENaoDuplicaSemMudanca() throws Exception {
        gravar("v1");
        gravar("v1"); // sem mudança de conteúdo: nada novo
        gravar("v2");
        JsonNode l = lista();
        assertThat(l).hasSize(2);
        assertThat(l.get(0).get("auto").asBoolean()).isTrue();
        String maisNova = l.get(0).get("id").asText();
        JsonNode v = read(mvc.perform(auth(get("/api/projects/" + id + "/versions/" + maisNova), natalia)).andExpect(status().isOk()));
        assertThat(v.at("/content/rfc/problem").asText()).isEqualTo("v1");
        assertThat(l.get(1).has("content")).as("a lista não traz o conteúdo").isFalse();
    }

    @Test
    void versaoNomeadaERestaurarComDesfazer() throws Exception {
        JsonNode s = read(mvc.perform(auth(post("/api/projects/" + id + "/versions"), natalia).content(body(Map.of("label", "  enviada ao mentor  "))))
                .andExpect(status().isCreated()));
        assertThat(s.get("label").asText()).isEqualTo("enviada ao mentor");
        gravar("estragado");

        Map<String, Object> req = Map.of("version", version);
        JsonNode p = read(mvc.perform(auth(post("/api/projects/" + id + "/versions/" + s.get("id").asText() + "/restore"), natalia).content(body(req)))
                .andExpect(status().isOk()));
        assertThat(p.at("/content/rfc/problem").asText()).isEqualTo("v0");
        assertThat(p.get("version").asLong()).isGreaterThan(version);

        JsonNode antes = lista().get(0);
        assertThat(antes.get("label").asText()).isEqualTo("Antes de restaurar");
        JsonNode v = read(mvc.perform(auth(get("/api/projects/" + id + "/versions/" + antes.get("id").asText()), natalia)));
        assertThat(v.at("/content/rfc/problem").asText()).as("dá para desfazer a restauração").isEqualTo("estragado");
    }

    @Test
    void restaurarComVersaoVelhaDa409() throws Exception {
        JsonNode s = read(mvc.perform(auth(post("/api/projects/" + id + "/versions"), natalia)).andExpect(status().isCreated()));
        long velha = version;
        gravar("v1");
        mvc.perform(auth(post("/api/projects/" + id + "/versions/" + s.get("id").asText() + "/restore"), natalia).content(body(Map.of("version", velha))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RS000202"));
    }

    @Test
    void outraPessoaNaoVeNemRestaura() throws Exception {
        JsonNode s = read(mvc.perform(auth(post("/api/projects/" + id + "/versions"), natalia)).andExpect(status().isCreated()));
        mvc.perform(auth(get("/api/projects/" + id + "/versions"), outra)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000201"));
        mvc.perform(auth(get("/api/projects/" + id + "/versions/" + s.get("id").asText()), outra)).andExpect(status().isNotFound());
        mvc.perform(auth(post("/api/projects/" + id + "/versions/" + s.get("id").asText() + "/restore"), outra).content(body(Map.of("version", version))))
                .andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/projects/" + id + "/versions/00000000-0000-0000-0000-000000000000"), natalia))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000205"));
    }

    @Test
    void mantemSoAs50AutomaticasMaisRecentes() throws Exception {
        mvc.perform(auth(post("/api/projects/" + id + "/versions"), natalia).content(body(Map.of("label", "marco")))).andExpect(status().isCreated());
        for (int i = 1; i <= 53; i++) gravar("v" + i);
        JsonNode l = lista();
        long autos = 0, nomeadas = 0;
        for (JsonNode v : l) if (v.get("auto").asBoolean()) autos++; else nomeadas++;
        assertThat(autos).isEqualTo(50);
        assertThat(nomeadas).as("nomeadas não são apagadas").isEqualTo(1);
    }
}
