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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class TokenApiTest extends ApiTestBase {

    private String natalia;
    private String outra;

    @BeforeEach
    void contas() throws Exception {
        natalia = register("Natalia", "natalia@exemplo.com");
        outra = register("Outra Pessoa", "outra@exemplo.com");
    }

    private JsonNode criar(String sessao, String nome) throws Exception {
        return read(mvc.perform(auth(post("/api/tokens"), sessao).content(body(Map.of("name", nome)))).andExpect(status().isCreated()));
    }

    @Test
    void tokenFuncionaComoLoginNasRotasDeProjeto() throws Exception {
        JsonNode t = criar(natalia, "Claude Code");
        String token = t.get("token").asText();
        assertThat(token).startsWith("rfcs_").hasSizeGreaterThan(40);
        assertThat(t.get("prefix").asText()).isEqualTo(token.substring(0, 9));

        Map<String, Object> req = new HashMap<>();
        req.put("name", "Pelo MCP");
        req.put("content", Map.of("rfc", Map.of("problem", "x")));
        mvc.perform(auth(post("/api/projects"), token).content(body(req))).andExpect(status().isCreated());
        JsonNode lista = read(mvc.perform(auth(get("/api/projects"), natalia)).andExpect(status().isOk()));
        assertThat(lista).hasSize(1);
        assertThat(lista.get(0).get("name").asText()).isEqualTo("Pelo MCP");

        JsonNode tokens = read(mvc.perform(auth(get("/api/tokens"), natalia)).andExpect(status().isOk()));
        assertThat(tokens).hasSize(1);
        assertThat(tokens.get(0).has("token")).as("a lista nunca mostra o valor").isFalse();
        assertThat(tokens.get(0).hasNonNull("lastUsedAt")).as("marca o último uso").isTrue();
    }

    @Test
    void tokenNaoGerenciaTokens() throws Exception {
        String token = criar(natalia, "Claude Code").get("token").asText();
        mvc.perform(auth(post("/api/tokens"), token).content(body(Map.of("name", "outro")))).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("RS000006"));
        mvc.perform(auth(get("/api/tokens"), token)).andExpect(status().isForbidden());
    }

    @Test
    void tokenNaoExcluiProjetoNemPublica() throws Exception {
        String token = criar(natalia, "Claude Code").get("token").asText();
        String id = read(mvc.perform(auth(post("/api/projects"), natalia).content(body(Map.of("name", "P")))).andExpect(status().isCreated())).get("id").asText();
        mvc.perform(auth(delete("/api/projects/" + id), token)).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("RS000006"));
        mvc.perform(auth(post("/api/projects/" + id + "/share"), token)).andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/projects/" + id), token)).andExpect(status().isOk());
        mvc.perform(auth(delete("/api/projects/" + id), natalia)).andExpect(status().isNoContent());
    }

    @Test
    void revogarDerrubaNaHoraEOutraPessoaNaoRevoga() throws Exception {
        JsonNode t = criar(natalia, "Claude Code");
        String token = t.get("token").asText();
        mvc.perform(auth(delete("/api/tokens/" + t.get("id").asText()), outra)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RS000007"));
        mvc.perform(auth(get("/api/projects"), token)).andExpect(status().isOk());
        mvc.perform(auth(delete("/api/tokens/" + t.get("id").asText()), natalia)).andExpect(status().isNoContent());
        mvc.perform(auth(get("/api/projects"), token)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("RS000002"));
    }

    @Test
    void tokenInventadoNaoEntra() throws Exception {
        mvc.perform(auth(get("/api/projects"), "rfcs_inventado1234567890")).andExpect(status().isUnauthorized());
        mvc.perform(auth(get("/api/projects"), "rfcs_")).andExpect(status().isUnauthorized());
    }

    @Test
    void cadaUmVeSoSeusProjetos() throws Exception {
        String token = criar(outra, "dela").get("token").asText();
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Da Natalia");
        String id = read(mvc.perform(auth(post("/api/projects"), natalia).content(body(req))).andExpect(status().isCreated())).get("id").asText();
        mvc.perform(auth(get("/api/projects/" + id), token)).andExpect(status().isNotFound());
    }
}
