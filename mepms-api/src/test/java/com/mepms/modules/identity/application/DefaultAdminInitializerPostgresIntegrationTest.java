package com.mepms.modules.identity.application;

import static org.assertj.core.api.Assertions.assertThat;

import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.UserRepository;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;

@EnabledIfPostgresAvailable
@SpringBootTest
@ActiveProfiles("dev")
@TestPropertySource(properties = {
        "app.bootstrap.admin.enabled=true",
        "app.bootstrap.admin.username=pg-dev-admin",
        "app.bootstrap.admin.email=pg-dev-admin@mepms.test",
        "app.bootstrap.admin.full-name=PG Dev Admin",
        "app.bootstrap.admin.password=PgDev#Str0ng!Pass2026"
})
class DefaultAdminInitializerPostgresIntegrationTest {

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.configurePostgresProperties(registry);
    }

    @Autowired
    private DefaultAdminInitializer defaultAdminInitializer;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @AfterEach
    void cleanUp() {
        userRepository.findByUsernameIgnoreCase("pg-dev-admin").ifPresent(user -> {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_id = ?", user.getId());
            jdbcTemplate.update("DELETE FROM refresh_tokens WHERE user_id = ?", user.getId());
            jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", user.getId());
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", user.getId());
        });
    }

    @Test
    void devBootstrapShouldSeedExternalAdminIdempotentlyWithSuperAdminRole() {
        long countBeforeSecondRun = userRepository.count();
        if (countBeforeSecondRun == 0) {
            defaultAdminInitializer.run(new DefaultApplicationArguments());
        }

        Optional<User> bootstrapped = userRepository.findByUsernameIgnoreCase("pg-dev-admin");
        assertThat(bootstrapped).isPresent();
        User admin = bootstrapped.get();
        assertThat(admin.getEmail()).isEqualTo("pg-dev-admin@mepms.test");
        assertThat(passwordEncoder.matches("PgDev#Str0ng!Pass2026", admin.getPasswordHash())).isTrue();
        assertThat(admin.getRoles()).anyMatch(role -> "SUPER_ADMIN".equals(role.getCode()));

        long countAfterFirstRun = userRepository.count();
        defaultAdminInitializer.run(new DefaultApplicationArguments());
        assertThat(userRepository.count()).isEqualTo(countAfterFirstRun);
    }
}
