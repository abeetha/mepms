package com.mepms.support;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.junit.jupiter.api.extension.ConditionEvaluationResult;
import org.junit.jupiter.api.extension.ExecutionCondition;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.DockerClientFactory;
import org.testcontainers.postgresql.PostgreSQLContainer;

public final class PostgresIntegrationTestSupport {

    private static final String TEST_JWT_SECRET =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";

    private static volatile PostgreSQLContainer sharedContainer;
    private static volatile Boolean dockerAvailableCache;

    private PostgresIntegrationTestSupport() {
    }

    @Target(ElementType.TYPE)
    @Retention(RetentionPolicy.RUNTIME)
    @ExtendWith(PostgresAvailabilityCondition.class)
    public @interface EnabledIfPostgresAvailable {
    }

    public static class PostgresAvailabilityCondition implements ExecutionCondition {

        @Override
        public ConditionEvaluationResult evaluateExecutionCondition(ExtensionContext context) {
            if (isExternalPostgresConfigured()) {
                return ConditionEvaluationResult.enabled("External PostgreSQL test database configured");
            }
            if (isDockerAvailable()) {
                return ConditionEvaluationResult.enabled("Docker available for PostgreSQL Testcontainers");
            }
            return ConditionEvaluationResult.disabled(
                    "Requires running Docker daemon (Testcontainers) or MEPMS_TEST_DB_URL pointing to a real PostgreSQL instance"
            );
        }
    }

    public static void configurePostgresProperties(DynamicPropertyRegistry registry) {
        if (isExternalPostgresConfigured()) {
            registry.add("spring.datasource.url", PostgresIntegrationTestSupport::externalDbUrl);
            registry.add("spring.datasource.username", PostgresIntegrationTestSupport::externalDbUser);
            registry.add("spring.datasource.password", PostgresIntegrationTestSupport::externalDbPassword);
        } else {
            PostgreSQLContainer container = getOrStartContainer();
            registry.add("spring.datasource.url", container::getJdbcUrl);
            registry.add("spring.datasource.username", container::getUsername);
            registry.add("spring.datasource.password", container::getPassword);
        }
        registry.add("app.jwt.secret", () -> TEST_JWT_SECRET);
        registry.add("app.jwt.issuer", () -> "mepms-api");
        registry.add("app.jwt.audience", () -> "");
        registry.add("app.jwt.clock-skew-seconds", () -> "30");
        registry.add("app.cors.allowed-origins", () -> "http://localhost:5173");
    }

    private static PostgreSQLContainer getOrStartContainer() {
        PostgreSQLContainer container = sharedContainer;
        if (container == null) {
            synchronized (PostgresIntegrationTestSupport.class) {
                container = sharedContainer;
                if (container == null) {
                    container = new PostgreSQLContainer("postgres:18-alpine")
                            .withDatabaseName("mepms_test")
                            .withUsername("mepms_test")
                            .withPassword("mepms_test_password");
                    container.start();
                    sharedContainer = container;
                }
            }
        }
        return container;
    }

    private static boolean isExternalPostgresConfigured() {
        String url = externalDbUrl();
        return url != null && !url.isBlank();
    }

    private static String externalDbUrl() {
        String prop = System.getProperty("mepms.test.db.url");
        return (prop != null && !prop.isBlank()) ? prop : System.getenv("MEPMS_TEST_DB_URL");
    }

    private static String externalDbUser() {
        String prop = System.getProperty("mepms.test.db.user");
        if (prop != null && !prop.isBlank()) {
            return prop;
        }
        String env = System.getenv("MEPMS_TEST_DB_USER");
        return (env != null && !env.isBlank()) ? env : "mepms_test";
    }

    private static String externalDbPassword() {
        String prop = System.getProperty("mepms.test.db.password");
        if (prop != null && !prop.isBlank()) {
            return prop;
        }
        String env = System.getenv("MEPMS_TEST_DB_PASSWORD");
        return (env != null && !env.isBlank()) ? env : "";
    }

    private static boolean isDockerAvailable() {
        Boolean cached = dockerAvailableCache;
        if (cached != null) {
            return cached;
        }
        boolean available;
        try {
            available = DockerClientFactory.instance().isDockerAvailable();
        } catch (Throwable ex) {
            available = false;
        }
        dockerAvailableCache = available;
        return available;
    }
}
