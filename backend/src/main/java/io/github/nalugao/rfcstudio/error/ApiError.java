package io.github.nalugao.rfcstudio.error;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;
import java.util.Map;

/**
 * Corpo de toda resposta de erro.
 *
 * @param code    código do catálogo (ex.: RS000202)
 * @param message mensagem legível, em português
 * @param details campos inválidos, quando houver
 * @param extra   informações extras do erro (ex.: currentVersion no conflito de versão)
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ApiError(String code, String message, List<FieldIssue> details, Map<String, Object> extra) {

    public record FieldIssue(String field, String message) {
    }

    public static ApiError of(ApiErrorCode code) {
        return new ApiError(code.code(), code.message(), List.of(), Map.of());
    }
}
