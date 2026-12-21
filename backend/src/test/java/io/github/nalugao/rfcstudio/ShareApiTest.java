package io.github.nalugao.rfcstudio;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ShareApiTest extends ApiTestBase {

    private String natalia;
    private String outra;
    private String projectId;

    @BeforeEach
    void projeto() throws Exception {
        natalia = register("Natalia", "natalia@exemplo.com");
        outra = register("Outra Pessoa", "outra@exemplo.com");
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Reservas");
        req.put("content", Map.of("rfc", Map.of("problem", "Organizar reservas")));
        projectId = read(mvc.perform(auth(post("/api/projects"), natalia).content(body(req))).andExpect(status().isCreated())).get("id").asText();
    }

    private String ligar(String token) throws Exception {
        return read(mvc.perform(auth(post("/api/projects/" + projectId + "/share"), token)).andExpect(status().isOk())).get("token").asText();
    }

    @Test
    void ligaLeSemLoginEDesliga() throws Exception {
        mvc.perform(auth(get("/api/projects/" + projectId + "/share"), natalia)).andExpect(status().isOk()).andExpect(jsonPath("$.token").doesNotExist());

        String link = ligar(natalia);
        assertThat(link).matches("[A-Za-z0-9_-]{32}");
        assertThat(ligar(natalia)).as("ligar de novo devolve o mesmo link").isEqualTo(link);

        JsonNode pub = read(mvc.perform(get("/api/public/projects/" + link))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Robots-Tag", "noindex, nofollow"))
                .andExpect(header().string("Cache-Control", "no-store")));
        assertThat(pub.get("name").asText()).isEqualTo("Reservas");
        assertThat(pub.at("/content/rfc/problem").asText()).isEqualTo("Organizar reservas");
        assertThat(pub.has("id")).as("não expõe o id do projeto").isFalse();

        mvc.perform(auth(delete("/api/projects/" + projectId + "/share"), natalia)).andExpect(status().isNoContent());
        mvc.perform(get("/api/public/projects/" + link)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000204"));
        assertThat(ligar(natalia)).as("religar gera outro link").isNotEqualTo(link);
    }

    @Test
    void ligarNaoMudaAVersaoDoProjeto() throws Exception {
        ligar(natalia);
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Reservas");
        req.put("content", Map.of("rfc", Map.of("problem", "Editado")));
        req.put("version", 0);
        mvc.perform(auth(put("/api/projects/" + projectId), natalia).content(body(req))).andExpect(status().isOk());
    }

    @Test
    void outraPessoaNaoLigaNemVe() throws Exception {
        mvc.perform(auth(post("/api/projects/" + projectId + "/share"), outra)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000201"));
        mvc.perform(auth(get("/api/projects/" + projectId + "/share"), outra)).andExpect(status().isNotFound());
        mvc.perform(auth(delete("/api/projects/" + projectId + "/share"), outra)).andExpect(status().isNotFound());
    }

    @Test
    void tokenInvalidoOuInexistente() throws Exception {
        mvc.perform(get("/api/public/projects/abc")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000204"));
        mvc.perform(get("/api/public/projects/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")).andExpect(status().isNotFound());
    }

    @Test
    void excluirOProjetoDerrubaOLink() throws Exception {
        String link = ligar(natalia);
        mvc.perform(auth(delete("/api/projects/" + projectId), natalia)).andExpect(status().isNoContent());
        mvc.perform(get("/api/public/projects/" + link)).andExpect(status().isNotFound());
    }
}
