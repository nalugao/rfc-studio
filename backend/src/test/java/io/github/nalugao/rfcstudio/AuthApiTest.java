package io.github.nalugao.rfcstudio;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AuthApiTest extends ApiTestBase {

    @Test
    void cadastraEntraEConsultaOProprioUsuario() throws Exception {
        String token = register("Natalia", "Natalia@Exemplo.com");

        mvc.perform(auth(get("/api/auth/me"), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Natalia"))
                .andExpect(jsonPath("$.email").value("natalia@exemplo.com"));

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "NATALIA@exemplo.com", "password", "senha-forte-123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value("natalia@exemplo.com"));
    }

    @Test
    void emailRepetidoRespondeConflito() throws Exception {
        register("Ana", "ana@exemplo.com");

        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "Outra Ana", "email", "ANA@exemplo.com", "password", "outra-senha-123"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RS000004"));
    }

    @Test
    void senhaErradaResponde401ComCodigoDoCatalogo() throws Exception {
        register("Bia", "bia@exemplo.com");

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("email", "bia@exemplo.com", "password", "errada-errada"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("RS000003"));
    }

    @Test
    void corpoInvalidoListaOsCampos() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(body(Map.of("name", "", "email", "nao-e-email", "password", "123"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("RS000001"))
                .andExpect(jsonPath("$.details.length()").value(3));
    }

    @Test
    void rotaProtegidaSemTokenResponde401() throws Exception {
        mvc.perform(get("/api/projects"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("RS000002"));

        mvc.perform(get("/api/projects").header("Authorization", "Bearer token-falso"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("RS000002"));
    }

    @Test
    void configPublicaNaoExigeLogin() throws Exception {
        mvc.perform(get("/api/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.registrationEnabled").value(true));
    }
}
