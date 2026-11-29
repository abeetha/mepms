package com.mepms.config;

import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.JwtProperties;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
public class ProductionSecurityValidator implements InitializingBean {

    private static final int MIN_JWT_SECRET_BYTES = 32;
    private static final int MIN_JWT_DISTINCT_CHARS = 12;
    private static final double MIN_JWT_SHANNON_ENTROPY = 3.2;
    private static final int MIN_DB_PASSWORD_LENGTH = 12;

    private static final List<String> FORBIDDEN_JWT_MARKERS = List.of(
            "change-this",
            "changeme",
            "local-dev",
            "dev-only",
            "do-not-use",
            "placeholder",
            "replace-with",
            "example",
            "default-secret",
            "test-secret",
            "mepms-local-dev",
            "mepms_dev"
    );

    private static final List<String> FORBIDDEN_DB_PASSWORDS = List.of(
            "mepms_dev_password",
            "postgres",
            "password",
            "admin",
            "changeme"
    );

    private final Environment environment;
    private final JwtProperties jwtProperties;
    private final AuthCookieProperties authCookieProperties;

    public ProductionSecurityValidator(
            Environment environment,
            JwtProperties jwtProperties,
            AuthCookieProperties authCookieProperties
    ) {
        this.environment = environment;
        this.jwtProperties = jwtProperties;
        this.authCookieProperties = authCookieProperties;
    }

    @Override
    public void afterPropertiesSet() {
        validateProfiles();
        validateDatabaseConfiguration();
        validateJwtConfiguration();
        validateCorsConfiguration();
        validateRefreshCookieConfiguration();
        validateBootstrapAdminDisabled();
    }

    private void validateProfiles() {
        if (environment.acceptsProfiles(Profiles.of("dev"))) {
            throw new IllegalStateException("Production profile 'prod' must not be combined with 'dev' profile");
        }
    }

    private void validateDatabaseConfiguration() {
        String url = environment.getProperty("spring.datasource.url");
        if (isBlankOrUnresolved(url)) {
            throw new IllegalStateException("Production database URL (DB_HOST, DB_PORT, DB_NAME) must be configured");
        }
        String username = environment.getProperty("spring.datasource.username");
        if (isBlankOrUnresolved(username)) {
            throw new IllegalStateException("Production database username (DB_USER) must be configured");
        }
        String password = environment.getProperty("spring.datasource.password");
        if (isBlankOrUnresolved(password)) {
            throw new IllegalStateException("Production database password (DB_PASSWORD) must be configured");
        }
        String lowerPassword = password.trim().toLowerCase(Locale.ROOT);
        if (FORBIDDEN_DB_PASSWORDS.contains(lowerPassword)) {
            throw new IllegalStateException("Production database password (DB_PASSWORD) must not use a default or development credential");
        }
        if (password.length() < MIN_DB_PASSWORD_LENGTH) {
            throw new IllegalStateException(
                    "Production database password (DB_PASSWORD) must be at least " + MIN_DB_PASSWORD_LENGTH + " characters"
            );
        }
    }

    private void validateJwtConfiguration() {
        String secret = jwtProperties.secret();
        if (isBlankOrUnresolved(secret)) {
            throw new IllegalStateException("Production JWT secret (JWT_SECRET) must be configured");
        }
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < MIN_JWT_SECRET_BYTES) {
            throw new IllegalStateException(
                    "Production JWT secret (JWT_SECRET) must be at least " + MIN_JWT_SECRET_BYTES + " bytes (256 bits) for HS256"
            );
        }
        String lowerSecret = secret.toLowerCase(Locale.ROOT);
        for (String marker : FORBIDDEN_JWT_MARKERS) {
            if (lowerSecret.contains(marker)) {
                throw new IllegalStateException(
                        "Production JWT secret (JWT_SECRET) appears to contain a development or placeholder value"
                );
            }
        }
        long distinctChars = secret.chars().distinct().count();
        double entropy = shannonEntropy(secret);
        if (distinctChars < MIN_JWT_DISTINCT_CHARS || entropy < MIN_JWT_SHANNON_ENTROPY) {
            throw new IllegalStateException(
                    "Production JWT secret (JWT_SECRET) has insufficient entropy; generate a cryptographically random 256-bit+ key"
            );
        }
        if (jwtProperties.issuer() == null || jwtProperties.issuer().isBlank()) {
            throw new IllegalStateException("Production JWT issuer (JWT_ISSUER) must be configured");
        }
    }

    private void validateCorsConfiguration() {
        String origins = environment.getProperty("app.cors.allowed-origins");
        if (isBlankOrUnresolved(origins)) {
            throw new IllegalStateException("Production CORS allowed origins (CORS_ALLOWED_ORIGINS) must be configured");
        }
        for (String origin : origins.split(",")) {
            if ("*".equals(origin.trim())) {
                throw new IllegalStateException("Production CORS allowed origins must not contain wildcard '*'");
            }
        }
    }

    private void validateRefreshCookieConfiguration() {
        if (!authCookieProperties.secure()) {
            throw new IllegalStateException(
                    "Production refresh token cookie (AUTH_REFRESH_COOKIE_SECURE) must have Secure=true"
            );
        }
        if (!authCookieProperties.path().startsWith("/api/v1/auth")) {
            throw new IllegalStateException(
                    "Production refresh token cookie path (AUTH_REFRESH_COOKIE_PATH) must be restricted to /api/v1/auth"
            );
        }
    }

    private void validateBootstrapAdminDisabled() {
        boolean bootstrapEnabled = Boolean.parseBoolean(
                environment.getProperty("app.bootstrap.admin.enabled", "false")
        );
        if (bootstrapEnabled) {
            throw new IllegalStateException("Automatic admin bootstrap (app.bootstrap.admin.enabled) is forbidden in production");
        }
    }

    private static boolean isBlankOrUnresolved(String value) {
        return value == null || value.isBlank() || value.contains("${");
    }

    private static double shannonEntropy(String value) {
        Map<Character, Integer> frequencies = new HashMap<>();
        for (int i = 0; i < value.length(); i++) {
            frequencies.merge(value.charAt(i), 1, Integer::sum);
        }
        double length = value.length();
        double entropy = 0.0;
        for (int count : frequencies.values()) {
            double p = count / length;
            entropy -= p * (Math.log(p) / Math.log(2.0));
        }
        return entropy;
    }
}
