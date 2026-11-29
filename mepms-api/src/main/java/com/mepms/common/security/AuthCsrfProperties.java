package com.mepms.common.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.auth.csrf")
public record AuthCsrfProperties(
        String headerName,
        String headerValue
) {

    public AuthCsrfProperties {
        if (headerName == null || headerName.isBlank()) {
            throw new IllegalStateException("app.auth.csrf.header-name must be configured");
        }
        String trimmedName = headerName.trim();
        if (!trimmedName.matches("^[A-Za-z0-9!#$%&'*+\\-.^_`|~]+$")) {
            throw new IllegalStateException("app.auth.csrf.header-name contains invalid HTTP header characters");
        }
        headerName = trimmedName;

        if (headerValue == null || headerValue.isBlank()) {
            throw new IllegalStateException("app.auth.csrf.header-value must be configured");
        }
        headerValue = headerValue.trim();
    }
}
