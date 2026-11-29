package com.mepms.modules.identity.application;

import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Component
@Profile("dev")
@ConditionalOnProperty(prefix = "app.bootstrap.admin", name = "enabled", havingValue = "true")
@RequiredArgsConstructor
public class DefaultAdminInitializer implements ApplicationRunner {

    private static final int MIN_BOOTSTRAP_PASSWORD_LENGTH = 12;
    private static final Set<String> FORBIDDEN_PASSWORDS = Set.of(
            "admin@12345",
            "admin12345678",
            "password12345",
            "changeme12345"
    );

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final BootstrapAdminProperties properties;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        validateBootstrapCredentials();

        if (userRepository.count() > 0) {
            log.debug("Skipping development admin bootstrap because user accounts already exist");
            return;
        }

        Role superAdminRole = roleRepository.findByCode("SUPER_ADMIN")
                .orElseThrow(() -> new IllegalStateException("SUPER_ADMIN role must be seeded by Flyway V001"));

        String username = properties.username().trim();
        String email = properties.email().trim().toLowerCase(Locale.ROOT);
        String fullName = (properties.fullName() == null || properties.fullName().isBlank())
                ? "MEPMS System Administrator"
                : properties.fullName().trim();

        User admin = User.builder()
                .username(username)
                .email(email)
                .fullName(fullName)
                .passwordHash(passwordEncoder.encode(properties.password()))
                .active(true)
                .roles(Set.of(superAdminRole))
                .build();

        userRepository.save(admin);
        log.info("Bootstrapped initial development SUPER_ADMIN account (username: {})", username);
    }

    private void validateBootstrapCredentials() {
        if (properties.username() == null || properties.username().isBlank()) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_USERNAME must be configured when app.bootstrap.admin.enabled=true"
            );
        }
        if (properties.email() == null || properties.email().isBlank() || !properties.email().contains("@")) {
            throw new IllegalStateException(
                    "A valid BOOTSTRAP_ADMIN_EMAIL must be configured when app.bootstrap.admin.enabled=true"
            );
        }
        String password = properties.password();
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_PASSWORD must be configured when app.bootstrap.admin.enabled=true"
            );
        }
        if (password.length() < MIN_BOOTSTRAP_PASSWORD_LENGTH) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_PASSWORD must be at least " + MIN_BOOTSTRAP_PASSWORD_LENGTH + " characters"
            );
        }
        if (FORBIDDEN_PASSWORDS.contains(password.trim().toLowerCase(Locale.ROOT))) {
            throw new IllegalStateException(
                    "BOOTSTRAP_ADMIN_PASSWORD must not use a known default or predictable password"
            );
        }
    }
}
