package com.mepms.common.security;

import java.util.Locale;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.auth.refresh-cookie")
public record AuthCookieProperties(
        String name,
        String path,
        boolean secure,
        String sameSite,
        String domain
) {

    public AuthCookieProperties {
        if (name == null || name.isBlank()) {
            throw new IllegalStateException("app.auth.refresh-cookie.name must be configured");
        }
        String trimmedName = name.trim();
        if (!trimmedName.matches("^[A-Za-z0-9!#$%&'*+\\-.^_`|~]+$")) {
            throw new IllegalStateException("app.auth.refresh-cookie.name contains invalid cookie token characters");
        }
        name = trimmedName;

        if (path == null || path.isBlank()) {
            throw new IllegalStateException("app.auth.refresh-cookie.path must be configured");
        }
        String trimmedPath = path.trim();
        if (!trimmedPath.startsWith("/") || trimmedPath.contains(";") || trimmedPath.chars().anyMatch(Character::isWhitespace)) {
            throw new IllegalStateException("app.auth.refresh-cookie.path must start with '/' and contain no whitespace or ';'");
        }
        path = trimmedPath;

        if (sameSite == null || sameSite.isBlank()) {
            throw new IllegalStateException("app.auth.refresh-cookie.same-site must be configured (Strict, Lax, or None)");
        }
        sameSite = normalizeSameSite(sameSite);

        if ("None".equals(sameSite) && !secure) {
            throw new IllegalStateException(
                    "app.auth.refresh-cookie.same-site=None requires app.auth.refresh-cookie.secure=true"
            );
        }

        if (domain == null || domain.isBlank()) {
            domain = null;
        } else {
            String trimmedDomain = domain.trim();
            if (trimmedDomain.contains(";") || trimmedDomain.chars().anyMatch(Character::isWhitespace)) {
                throw new IllegalStateException("app.auth.refresh-cookie.domain contains invalid characters");
            }
            domain = trimmedDomain;
        }
    }

    public boolean isSameSiteNone() {
        return "None".equals(sameSite);
    }

    private static String normalizeSameSite(String raw) {
        String normalized = raw.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "strict" -> "Strict";
            case "lax" -> "Lax";
            case "none" -> "None";
            default -> throw new IllegalStateException(
                    "app.auth.refresh-cookie.same-site must be one of Strict, Lax, or None"
            );
        };
    }
}
