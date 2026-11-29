package com.mepms.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.AuthCsrfProperties;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class ProductionSecurityConfigurationTest {

    private static final String STRONG_PROD_JWT_SECRET =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";
    private static final String STRONG_PROD_DB_PASSWORD = "ProdDb#Str0ng!Pass2026";

    private final ApplicationContextRunner yamlContextRunner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(
                    JwtConfig.class,
                    ProductionSecurityValidator.class,
                    JwtTokenProvider.class,
                    CorsConfig.class
            );

    @Configuration
    @EnableConfigurationProperties({JwtProperties.class, AuthCookieProperties.class, AuthCsrfProperties.class})
    static class JwtConfig {
    }

    @Test
    void prodProfileShouldFailWhenJwtSecretIsMissing() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com"
                )
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void prodProfileShouldFailWhenDatabasePasswordIsMissing() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void prodProfileShouldFailWhenDatabaseUserIsMissing() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void prodProfileShouldFailWhenCorsAllowedOriginsIsMissing() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void prodProfileShouldRejectShortJwtSecret() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=too-short-secret"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("at least 32 bytes");
                });
    }

    @Test
    void prodProfileShouldRejectDevelopmentPlaceholderJwtSecret() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=change-this-to-a-long-random-256-bit-secret-key-for-local-dev-only-123456"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("development or placeholder");
                });
    }

    @Test
    void prodProfileShouldRejectLowEntropyJwtSecret() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("insufficient entropy");
                });
    }

    @Test
    void prodProfileShouldRejectDevDatabasePassword() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=mepms_dev_password",
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("default or development credential");
                });
    }

    @Test
    void prodProfileShouldRejectWildcardCorsOrigin() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=*",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("wildcard");
                });
    }

    @Test
    void prodProfileShouldRejectCombinedDevAndProdProfiles() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=dev,prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("must not be combined with 'dev'");
                });
    }

    @Test
    void prodProfileShouldRejectBootstrapAdminEnabled() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET,
                        "app.bootstrap.admin.enabled=true"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("Automatic admin bootstrap");
                });
    }

    @Test
    void prodProfileShouldRejectInsecureRefreshCookie() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET,
                        "AUTH_REFRESH_COOKIE_SECURE=false"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("Secure=true");
                });
    }

    @Test
    void prodProfileShouldRejectOverlyBroadRefreshCookiePath() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET,
                        "AUTH_REFRESH_COOKIE_PATH=/"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("/api/v1/auth");
                });
    }

    @Test
    void prodProfileShouldStartWithStrongSecrets() {
        yamlContextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "DB_HOST=db.internal",
                        "DB_PORT=5432",
                        "DB_NAME=mepms_prod",
                        "DB_USER=mepms_prod_user",
                        "DB_PASSWORD=" + STRONG_PROD_DB_PASSWORD,
                        "CORS_ALLOWED_ORIGINS=https://erp.example.com",
                        "JWT_SECRET=" + STRONG_PROD_JWT_SECRET,
                        "JWT_ISSUER=mepms-prod-api",
                        "JWT_AUDIENCE=mepms-web"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(ProductionSecurityValidator.class);
                    assertThat(context).hasSingleBean(JwtTokenProvider.class);
                    AuthCookieProperties cookieProps = context.getBean(AuthCookieProperties.class);
                    assertThat(cookieProps.secure()).isTrue();
                    assertThat(cookieProps.sameSite()).isEqualTo("Strict");
                    assertThat(cookieProps.path()).isEqualTo("/api/v1/auth");
                    assertThat(cookieProps.domain()).isNull();
                });
    }

    @Test
    void devProfileShouldRemainFunctionalWithLocalDefaults() {
        yamlContextRunner
                .withPropertyValues("spring.profiles.active=dev")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(ProductionSecurityValidator.class);
                    assertThat(context).hasSingleBean(JwtTokenProvider.class);
                    AuthCookieProperties cookieProps = context.getBean(AuthCookieProperties.class);
                    assertThat(cookieProps.secure()).isFalse();
                    assertThat(cookieProps.sameSite()).isEqualTo("Strict");
                    assertThat(cookieProps.path()).isEqualTo("/api/v1/auth");
                    assertThat(cookieProps.domain()).isNull();
                });
    }
}
