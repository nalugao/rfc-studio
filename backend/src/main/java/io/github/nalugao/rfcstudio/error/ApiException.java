package io.github.nalugao.rfcstudio.error;

import java.util.Map;

/** Erro de regra de negócio com um código do catálogo. */
public class ApiException extends RuntimeException {

    private final ApiErrorCode errorCode;
    private final Map<String, Object> extra;

    public ApiException(ApiErrorCode errorCode) {
        this(errorCode, Map.of());
    }

    public ApiException(ApiErrorCode errorCode, Map<String, Object> extra) {
        super(errorCode.message());
        this.errorCode = errorCode;
        this.extra = extra;
    }

    public ApiErrorCode errorCode() {
        return errorCode;
    }

    public Map<String, Object> extra() {
        return extra;
    }
}
