package com.mepms.modules.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.mepms.common.audit.AuditService;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.modules.identity.domain.RefreshToken;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import java.lang.reflect.Method;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Unit tests for {@link AuthService} logic and transaction-boundary wiring.
 * Real PostgreSQL persistence and REQUIRES_NEW commit-on-rollback behavior are
 * verified separately in {@link AuthServicePostgresIntegrationTest}.
 */
class AuthServiceTest {

    private static final String TEST_SECRET =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";

    private AuthenticationManager authenticationManager;
    private JwtTokenProvider jwtTokenProvider;
    private UserRepository userRepository;
    private RefreshTokenRepository refreshTokenRepository;
    private RefreshTokenRevocationService refreshTokenRevocationService;
    private AuditService auditService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        authenticationManager = mock(AuthenticationManager.class);
        jwtTokenProvider = new JwtTokenProvider(
                new JwtProperties(TEST_SECRET, "mepms-api", null, 30L, 900L, 604800L)
        );
        userRepository = mock(UserRepository.class);
        refreshTokenRepository = mock(RefreshTokenRepository.class);
        refreshTokenRevocationService = mock(RefreshTokenRevocationService.class);
        auditService = mock(AuditService.class);
        authService = new AuthService(
                authenticationManager,
                jwtTokenProvider,
                userRepository,
                refreshTokenRepository,
                refreshTokenRevocationService,
                auditService
        );
    }

    @Test
    void reuseOfRevokedRefreshTokenShouldDelegateToIndependentRevocationServiceAndThrow() {
        User user = sampleUser(true);
        String rawToken = "revoked-raw-refresh-token";
        RefreshToken revoked = RefreshToken.builder()
                .id(100L)
                .user(user)
                .tokenHash(jwtTokenProvider.sha256Hex(rawToken))
                .createdAt(Instant.now().minusSeconds(600))
                .expiresAt(Instant.now().plusSeconds(3600))
                .revokedAt(Instant.now().minusSeconds(60))
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(jwtTokenProvider.sha256Hex(rawToken)))
                .thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> authService.refresh(rawToken))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("already been revoked");

        verify(refreshTokenRevocationService).revokeAllActiveTokensOnReuse(eq(7L), eq("merchandiser01"), any(Instant.class));
        verify(refreshTokenRepository, never()).revokeAllActiveByUserId(any(), any());
    }

    @Test
    void refreshShouldRotateActiveTokenAndIssueNewCredentials() {
        User user = sampleUser(true);
        String rawToken = "active-raw-refresh-token";
        RefreshToken active = RefreshToken.builder()
                .id(101L)
                .user(user)
                .tokenHash(jwtTokenProvider.sha256Hex(rawToken))
                .createdAt(Instant.now().minusSeconds(60))
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();

        when(refreshTokenRepository.findByTokenHashForUpdate(jwtTokenProvider.sha256Hex(rawToken)))
                .thenReturn(Optional.of(active));

        AuthService.AuthTokensResult result = authService.refresh(rawToken);

        assertThat(active.isRevoked()).isTrue();
        assertThat(result.rawRefreshToken()).isNotBlank().isNotEqualTo(rawToken);
        assertThat(jwtTokenProvider.parseAndValidate(result.response().accessToken()).username())
                .isEqualTo("merchandiser01");
        verify(refreshTokenRevocationService, never()).revokeAllActiveTokensOnReuse(any(), any(), any());
    }

    @Test
    void refreshShouldRejectExpiredTokenAndDisabledUser() {
        User inactiveUser = sampleUser(false);
        String rawExpired = "expired-token";
        RefreshToken expired = RefreshToken.builder()
                .id(102L)
                .user(sampleUser(true))
                .tokenHash(jwtTokenProvider.sha256Hex(rawExpired))
                .createdAt(Instant.now().minusSeconds(7200))
                .expiresAt(Instant.now().minusSeconds(1))
                .build();
        when(refreshTokenRepository.findByTokenHashForUpdate(jwtTokenProvider.sha256Hex(rawExpired)))
                .thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.refresh(rawExpired))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("expired");

        String rawInactive = "inactive-user-token";
        RefreshToken inactiveToken = RefreshToken.builder()
                .id(103L)
                .user(inactiveUser)
                .tokenHash(jwtTokenProvider.sha256Hex(rawInactive))
                .createdAt(Instant.now().minusSeconds(60))
                .expiresAt(Instant.now().plusSeconds(3600))
                .build();
        when(refreshTokenRepository.findByTokenHashForUpdate(jwtTokenProvider.sha256Hex(rawInactive)))
                .thenReturn(Optional.of(inactiveToken));

        assertThatThrownBy(() -> authService.refresh(rawInactive))
                .isInstanceOf(DisabledException.class);
    }

    @Test
    void revocationServiceMustDeclareRequiresNewTransactionPropagation() throws NoSuchMethodException {
        Method method = RefreshTokenRevocationService.class.getMethod(
                "revokeAllActiveTokensOnReuse", Long.class, String.class, Instant.class
        );
        Transactional transactional = method.getAnnotation(Transactional.class);
        assertThat(transactional).isNotNull();
        assertThat(transactional.propagation()).isEqualTo(Propagation.REQUIRES_NEW);
    }

    private static User sampleUser(boolean active) {
        Role role = Role.builder().id(1L).code("MERCHANDISER").name("Merchandiser").permissions(Set.of()).build();
        return User.builder()
                .id(7L)
                .username("merchandiser01")
                .email("merchandiser01@mepms.example")
                .fullName("Test Merchandiser")
                .passwordHash("$2a$12$dummyhash")
                .active(active)
                .roles(Set.of(role))
                .build();
    }
}
