package io.github.nalugao.rfcstudio;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProjectApiTest extends ApiTestBase {

    private String natalia;
    private String outra;

    @BeforeEach
    void contas() throws Exception {
        natalia = register("Natalia", "natalia@exemplo.com");
        outra = register("Outra Pessoa", "outra@exemplo.com");
    }

    private JsonNode criarPasta(String token, String nome) throws Exception {
        return read(mvc.perform(auth(post("/api/folders"), token).content(body(Map.of("name", nome))))
                .andExpect(status().isCreated()));
    }

    private JsonNode criarProjeto(String token, String nome, String folderId) throws Exception {
        Map<String, Object> req = new HashMap<>();
        req.put("name", nome);
        req.put("folderId", folderId);
        req.put("content", Map.of("rfc", Map.of("problem", "Organizar reservas")));
        return read(mvc.perform(auth(post("/api/projects"), token).content(body(req))).andExpect(status().isCreated()));
    }

    private Map<String, Object> gravacao(String nome, String folderId, Object content, long version) {
        Map<String, Object> req = new HashMap<>();
        req.put("name", nome);
        req.put("folderId", folderId);
        req.put("content", content);
        req.put("version", version);
        return req;
    }

    @Test
    void criaPastaEProjetoELista() throws Exception {
        String pasta = criarPasta(natalia, "Bootcamp").get("id").asText();
        JsonNode p = criarProjeto(natalia, "Biblioteca", pasta);

        assertThat(p.get("version").asLong()).isZero();
        assertThat(p.at("/content/rfc/problem").asText()).isEqualTo("Organizar reservas");
        assertThat(p.at("/content/schemaVersion").asInt()).isEqualTo(1);

        mvc.perform(auth(get("/api/projects"), natalia))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Biblioteca"))
                .andExpect(jsonPath("$[0].folderId").value(pasta))
                .andExpect(jsonPath("$[0].content").doesNotExist());

        mvc.perform(auth(get("/api/folders"), natalia))
                .andExpect(jsonPath("$[0].name").value("Bootcamp"));
    }

    @Test
    void gravarComVersaoAntigaRespondeConflitoComAVersaoAtual() throws Exception {
        JsonNode p = criarProjeto(natalia, "Reservas", null);
        String id = p.get("id").asText();

        JsonNode salvo = read(mvc.perform(auth(put("/api/projects/" + id), natalia)
                        .content(body(gravacao("Reservas v2", null, Map.of("rfc", Map.of("problem", "novo")), 0))))
                .andExpect(status().isOk()));
        assertThat(salvo.get("version").asLong()).isEqualTo(1);
        assertThat(salvo.get("name").asText()).isEqualTo("Reservas v2");

        // Outra aba ainda acha que está na versão 0.
        mvc.perform(auth(put("/api/projects/" + id), natalia)
                        .content(body(gravacao("Reservas", null, Map.of(), 0))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RS000202"))
                .andExpect(jsonPath("$.extra.currentVersion").value(1));

        mvc.perform(auth(get("/api/projects/" + id), natalia))
                .andExpect(jsonPath("$.content.rfc.problem").value("novo"));
    }

    @Test
    void projetoDeOutraPessoaPareceInexistente() throws Exception {
        String id = criarProjeto(natalia, "Privado", null).get("id").asText();

        mvc.perform(auth(get("/api/projects/" + id), outra))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RS000201"));
        mvc.perform(auth(delete("/api/projects/" + id), outra))
                .andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/projects"), outra))
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void naoDeixaUsarPastaDeOutraPessoa() throws Exception {
        String pastaAlheia = criarPasta(outra, "Dela").get("id").asText();
        Map<String, Object> req = new HashMap<>();
        req.put("name", "Teste");
        req.put("folderId", pastaAlheia);

        mvc.perform(auth(post("/api/projects"), natalia).content(body(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RS000101"));
    }

    @Test
    void excluirPastaMantemOsProjetosSemPasta() throws Exception {
        String pasta = criarPasta(natalia, "Antiga").get("id").asText();
        String id = criarProjeto(natalia, "Sobrevive", pasta).get("id").asText();

        mvc.perform(auth(delete("/api/folders/" + pasta), natalia)).andExpect(status().isNoContent());

        mvc.perform(auth(get("/api/projects/" + id), natalia))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.folderId").doesNotExist());
    }

    @Test
    void duplicaEExclui() throws Exception {
        String id = criarProjeto(natalia, "Original", null).get("id").asText();

        mvc.perform(auth(post("/api/projects/" + id + "/duplicate"), natalia))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Original (cópia)"))
                .andExpect(jsonPath("$.content.rfc.problem").value("Organizar reservas"));

        mvc.perform(auth(delete("/api/projects/" + id), natalia)).andExpect(status().isNoContent());
        mvc.perform(auth(get("/api/projects"), natalia)).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void criaProjetoAPartirDoModelo() throws Exception {
        mvc.perform(get("/api/templates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].key").value("reserva-de-salas"));

        JsonNode p = read(mvc.perform(auth(post("/api/projects/from-template/reserva-de-salas"), natalia))
                .andExpect(status().isCreated()));
        assertThat(p.at("/content/endpoints").size()).isGreaterThan(3);
        assertThat(p.at("/content/schema/tables").size()).isEqualTo(3);

        mvc.perform(auth(post("/api/projects/from-template/nao-existe"), natalia))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("RS000301"));
    }

    @Test
    void conteudoPrecisaSerObjeto() throws Exception {
        String id = criarProjeto(natalia, "X", null).get("id").asText();
        mvc.perform(auth(put("/api/projects/" + id), natalia).content(body(gravacao("X", null, List.of(1, 2), 0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("RS000001"));
    }
}
