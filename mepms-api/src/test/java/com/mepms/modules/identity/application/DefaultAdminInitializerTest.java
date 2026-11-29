package com.mepms.modules.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class DefaultAdminInitializerTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withUserConfiguration(TestConfig.class, DefaultAdminInitializer.class);

    @Configuration
    @EnableConfigurationProperties(BootstrapAdminProperties.class)
    static class TestConfig {

        @Bean
        UserRepository userRepository() {
            return mock(UserRepository.class);
        }

        @Bean
        RoleRepository roleRepository() {
            return mock(RoleRepository.class);
        }

        @Bean
        PasswordEncoder passwordEncoder() {
            return new BCryptPasswordEncoder(4);
        }
    }

    @Test
    void initializerBeanShouldNeverBeRegisteredInProdProfile() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=prod",
                        "app.bootstrap.admin.enabled=true",
                        "app.bootstrap.admin.username=dev-admin",
                        "app.bootstrap.admin.email=dev-admin@example.com",
                        "app.bootstrap.admin.password=Sup3r!Str0ng#Bootstrap"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(DefaultAdminInitializer.class);
                });
    }

    @Test
    void initializerBeanShouldNotBeRegisteredInDevProfileWhenDisabledByDefault() {
        contextRunner
                .withPropertyValues("spring.profiles.active=dev")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(DefaultAdminInitializer.class);
                });
    }

    @Test
    void initializerBeanShouldBeRegisteredInDevProfileWhenExplicitlyEnabled() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=dev",
                        "app.bootstrap.admin.enabled=true",
                        "app.bootstrap.admin.username=dev-superadmin",
                        "app.bootstrap.admin.email=dev-superadmin@example.com",
                        "app.bootstrap.admin.password=Sup3r!Str0ng#Bootstrap"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(DefaultAdminInitializer.class);
                });
    }

    @Test
    void runShouldRejectMissingBootstrapCredentials() {
        UserRepository userRepository = mock(UserRepository.class);
        RoleRepository roleRepository = mock(RoleRepository.class);
        PasswordEncoder encoder = new BCryptPasswordEncoder(4);
        BootstrapAdminProperties missingPassword = new BootstrapAdminProperties(
                true, "dev-admin", "dev-admin@example.com", "Dev Admin", ""
        );

        DefaultAdminInitializer initializer = new DefaultAdminInitializer(
                userRepository, roleRepository, encoder, missingPassword
        );

        assertThatThrownBy(() -> initializer.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BOOTSTRAP_ADMIN_PASSWORD");
        verify(userRepository, never()).save(any());
    }

    @Test
    void runShouldRejectShortOrPredictableDefaultPassword() {
        UserRepository userRepository = mock(UserRepository.class);
        RoleRepository roleRepository = mock(RoleRepository.class);
        PasswordEncoder encoder = new BCryptPasswordEncoder(4);
        BootstrapAdminProperties defaultPasswordProps = new BootstrapAdminProperties(
                true, "admin", "admin@mepms.local", "Admin", "Admin@12345"
        );

        DefaultAdminInitializer initializer = new DefaultAdminInitializer(
                userRepository, roleRepository, encoder, defaultPasswordProps
        );

        assertThatThrownBy(() -> initializer.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BOOTSTRAP_ADMIN_PASSWORD");
        verify(userRepository, never()).save(any());
    }

    @Test
    void runShouldCreateSuperAdminWithEncodedPasswordAndNeverLogSecret() {
        UserRepository userRepository = mock(UserRepository.class);
        RoleRepository roleRepository = mock(RoleRepository.class);
        PasswordEncoder encoder = new BCryptPasswordEncoder(4);
        String rawSecretPassword = "ExterN@l#DevAdmin!2026";
        BootstrapAdminProperties props = new BootstrapAdminProperties(
                true, "dev-operator", "Dev.Operator@Example.com", "Local Dev Operator", rawSecretPassword
        );
        Role superAdminRole = Role.builder().id(1L).code("SUPER_ADMIN").name("Super Administrator").build();

        when(userRepository.count()).thenReturn(0L);
        when(roleRepository.findByCode("SUPER_ADMIN")).thenReturn(Optional.of(superAdminRole));

        Logger logger = (Logger) LoggerFactory.getLogger(DefaultAdminInitializer.class);
        ListAppender<ILoggingEvent> logAppender = new ListAppender<>();
        logAppender.start();
        logger.addAppender(logAppender);

        try {
            DefaultAdminInitializer initializer = new DefaultAdminInitializer(
                    userRepository, roleRepository, encoder, props
            );
            initializer.run(new DefaultApplicationArguments());

            ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
            verify(userRepository).save(captor.capture());
            User saved = captor.getValue();

            assertThat(saved.getUsername()).isEqualTo("dev-operator");
            assertThat(saved.getEmail()).isEqualTo("dev.operator@example.com");
            assertThat(saved.getFullName()).isEqualTo("Local Dev Operator");
            assertThat(saved.getPasswordHash()).isNotEqualTo(rawSecretPassword);
            assertThat(encoder.matches(rawSecretPassword, saved.getPasswordHash())).isTrue();
            assertThat(saved.getRoles()).containsExactly(superAdminRole);

            assertThat(logAppender.list)
                    .allSatisfy(event -> assertThat(event.getFormattedMessage()).doesNotContain(rawSecretPassword));
            assertThat(props.toString()).doesNotContain(rawSecretPassword).contains("[REDACTED]");
        } finally {
            logger.detachAppender(logAppender);
        }
    }

    @Test
    void runShouldSkipWhenUsersAlreadyExist() {
        UserRepository userRepository = mock(UserRepository.class);
        RoleRepository roleRepository = mock(RoleRepository.class);
        PasswordEncoder encoder = new BCryptPasswordEncoder(4);
        BootstrapAdminProperties props = new BootstrapAdminProperties(
                true, "dev-operator", "dev.operator@example.com", "Local Dev Operator", "ExterN@l#DevAdmin!2026"
        );
        when(userRepository.count()).thenReturn(1L);

        DefaultAdminInitializer initializer = new DefaultAdminInitializer(
                userRepository, roleRepository, encoder, props
        );
        initializer.run(new DefaultApplicationArguments());

        verify(userRepository, never()).save(any());
        verify(roleRepository, never()).findByCode(any());
    }
}
