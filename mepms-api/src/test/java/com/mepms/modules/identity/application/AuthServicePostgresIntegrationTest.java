package com.mepms.modules.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mepms.common.audit.AuditLog;
import com.mepms.common.audit.AuditLogRepository;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.modules.identity.api.dto.AuthDtos.LoginRequest;
import com.mepms.modules.identity.domain.RefreshToken;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@EnabledIfPostgresAvailable
@SpringBootTest
@ActiveProfiles("test")
class AuthServicePostgresIntegrationTest {

    private static final String USER_PASSWORD = "TestUser#Str0ng!2026";

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.configurePostgresProperties(registry);
    }

    @Autowired
    private AuthService authService;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final List<Long> createdUserIds = new ArrayList<>();

    @AfterEach
    void cleanUpTestUsers() {
        for (Long userId : createdUserIds) {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_id = ?", userId);
            jdbcTemplate.update("DELETE FROM refresh_tokens WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", userId);
        }
        createdUserIds.clear();
    }

    @Test
    void loginAndRefreshShouldRotateRefreshTokenAndPersistRevocation() {
        User user = createTestUser("rotate", true);

        AuthService.AuthTokensResult loginResult = authService.login(new LoginRequest(user.getUsername(), USER_PASSWORD));
        assertThat(loginResult.rawRefreshToken()).isNotBlank();
        assertThat(jwtTokenProvider.parseAndValidate(loginResult.response().accessToken()).username())
                .isEqualTo(user.getUsername());

        String initialHash = jwtTokenProvider.sha256Hex(loginResult.rawRefreshToken());
        RefreshToken initialStored = refreshTokenRepository.findByTokenHash(initialHash).orElseThrow();
        assertThat(initialStored.isRevoked()).isFalse();

        AuthService.AuthTokensResult rotatedResult = authService.refresh(loginResult.rawRefreshToken());
        assertThat(rotatedResult.rawRefreshToken()).isNotBlank().isNotEqualTo(loginResult.rawRefreshToken());
        assertThat(jwtTokenProvider.parseAndValidate(rotatedResult.response().accessToken()).username())
                .isEqualTo(user.getUsername());

        RefreshToken oldTokenReloaded = refreshTokenRepository.findByTokenHash(initialHash).orElseThrow();
        RefreshToken newTokenReloaded = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(rotatedResult.rawRefreshToken()))
                .orElseThrow();

        assertThat(oldTokenReloaded.isRevoked()).isTrue();
        assertThat(newTokenReloaded.isRevoked()).isFalse();
    }

    @Test
    void reusingRevokedRefreshTokenShouldCommitRevocationOfAllActiveTokensDespiteException() {
        User victim = createTestUser("reuse_victim", true);
        User otherUser = createTestUser("reuse_other", true);

        AuthService.AuthTokensResult session1Login = authService.login(new LoginRequest(victim.getUsername(), USER_PASSWORD));
        AuthService.AuthTokensResult session2Login = authService.login(new LoginRequest(victim.getUsername(), USER_PASSWORD));
        AuthService.AuthTokensResult otherUserLogin = authService.login(new LoginRequest(otherUser.getUsername(), USER_PASSWORD));

        // Rotate session 1: session1Login.rawRefreshToken() becomes revoked, session1Rotated is now active
        AuthService.AuthTokensResult session1Rotated = authService.refresh(session1Login.rawRefreshToken());

        // Sanity check before reuse attack: 2 active tokens + 1 revoked token for victim
        List<RefreshToken> victimTokensBefore = refreshTokenRepository.findAllByUserId(victim.getId());
        assertThat(victimTokensBefore).hasSize(3);
        assertThat(victimTokensBefore.stream().filter(rt -> !rt.isRevoked()).count()).isEqualTo(2);

        // Reuse the already-revoked token from session 1 -> must fail with BadCredentialsException
        assertThatThrownBy(() -> authService.refresh(session1Login.rawRefreshToken()))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("already been revoked");

        // Verify directly in PostgreSQL that REQUIRES_NEW revocation COMMITTED despite the thrown exception
        List<RefreshToken> victimTokensAfter = refreshTokenRepository.findAllByUserId(victim.getId());
        assertThat(victimTokensAfter).hasSize(3);
        assertThat(victimTokensAfter).allMatch(RefreshToken::isRevoked);

        // Verify other user's active refresh token was NOT touched
        RefreshToken otherUserToken = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(otherUserLogin.rawRefreshToken()))
                .orElseThrow();
        assertThat(otherUserToken.isRevoked()).isFalse();

        // Verify reuse detection security audit log was committed
        Page<AuditLog> reuseAuditLogs = auditLogRepository.search(
                "IDENTITY", "REFRESH_TOKEN_REUSE_DETECTED", victim.getUsername(), PageRequest.of(0, 10)
        );
        assertThat(reuseAuditLogs.getContent()).isNotEmpty();

        // Verify previously active tokens for victim are now rejected
        assertThatThrownBy(() -> authService.refresh(session1Rotated.rawRefreshToken()))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> authService.refresh(session2Login.rawRefreshToken()))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void logoutShouldRevokeTargetTokenAndPersistAuditLog() {
        User user = createTestUser("logout", true);

        AuthService.AuthTokensResult session1 = authService.login(new LoginRequest(user.getUsername(), USER_PASSWORD));
        AuthService.AuthTokensResult session2 = authService.login(new LoginRequest(user.getUsername(), USER_PASSWORD));

        authService.logout(session1.rawRefreshToken());

        RefreshToken revokedSession1 = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(session1.rawRefreshToken()))
                .orElseThrow();
        RefreshToken activeSession2 = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(session2.rawRefreshToken()))
                .orElseThrow();

        assertThat(revokedSession1.isRevoked()).isTrue();
        assertThat(activeSession2.isRevoked()).isFalse();

        Page<AuditLog> logoutAuditLogs = auditLogRepository.search(
                "IDENTITY", "LOGOUT", user.getUsername(), PageRequest.of(0, 10)
        );
        assertThat(logoutAuditLogs.getContent()).isNotEmpty();

        // Session 2 remains usable until session 1 is replayed
        AuthService.AuthTokensResult rotatedSession2 = authService.refresh(session2.rawRefreshToken());
        assertThat(rotatedSession2.rawRefreshToken()).isNotBlank();

        // Replaying logged-out session 1 fails and revokes rotatedSession2
        assertThatThrownBy(() -> authService.refresh(session1.rawRefreshToken()))
                .isInstanceOf(BadCredentialsException.class);
        RefreshToken rotatedSession2After = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(rotatedSession2.rawRefreshToken()))
                .orElseThrow();
        assertThat(rotatedSession2After.isRevoked()).isTrue();

        // Safe no-ops
        authService.logout(null);
        authService.logout("   ");
        authService.logout("non-existent-refresh-token");
    }

    @Test
    void refreshShouldRejectExpiredTokenAndDisabledUser() {
        User user = createTestUser("expired", true);
        String expiredRaw = jwtTokenProvider.generateOpaqueRefreshToken();
        refreshTokenRepository.save(RefreshToken.builder()
                .user(user)
                .tokenHash(jwtTokenProvider.sha256Hex(expiredRaw))
                .createdAt(Instant.now().minusSeconds(7200))
                .expiresAt(Instant.now().minusSeconds(60))
                .build());

        assertThatThrownBy(() -> authService.refresh(expiredRaw))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessageContaining("expired");

        User disabledUser = createTestUser("disabled", false);
        String disabledUserRaw = jwtTokenProvider.generateOpaqueRefreshToken();
        refreshTokenRepository.save(RefreshToken.builder()
                .user(disabledUser)
                .tokenHash(jwtTokenProvider.sha256Hex(disabledUserRaw))
                .createdAt(Instant.now().minusSeconds(60))
                .expiresAt(Instant.now().plusSeconds(3600))
                .build());

        assertThatThrownBy(() -> authService.refresh(disabledUserRaw))
                .isInstanceOf(DisabledException.class);
    }

    private User createTestUser(String prefix, boolean active) {
        Role role = roleRepository.findByCode("MERCHANDISER")
                .orElseThrow(() -> new IllegalStateException("MERCHANDISER role must be seeded by Flyway V001"));
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User user = User.builder()
                .username(prefix + "_" + suffix)
                .email(prefix + "_" + suffix + "@mepms.test")
                .fullName("Test User " + prefix)
                .passwordHash(passwordEncoder.encode(USER_PASSWORD))
                .active(active)
                .roles(Set.of(role))
                .build();
        User saved = userRepository.save(user);
        createdUserIds.add(saved.getId());
        return saved;
    }
}
