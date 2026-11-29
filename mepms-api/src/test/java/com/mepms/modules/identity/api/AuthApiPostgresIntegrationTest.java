package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.audit.AuditLog;
import com.mepms.common.audit.AuditLogRepository;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.modules.identity.domain.RefreshToken;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@EnabledIfPostgresAvailable
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthApiPostgresIntegrationTest {

    private static final String USER_PASSWORD = "ApiUser#Str0ng!2026";
    private static final String TRUSTED_ORIGIN = "http://localhost:5173";
    private static final String CSRF_HEADER = "X-Requested-With";
    private static final String CSRF_VALUE = "XMLHttpRequest";
    private static final String REFRESH_COOKIE_NAME = "mepms_refresh_token";

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.configurePostgresProperties(registry);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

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
    void loginMeAndRbacFlowShouldPersistRefreshTokenAuditLogAndEnforceAuthorization() throws Exception {
        User user = createTestUser("api_login", true);

        MvcResult loginResult = performLogin(user.getUsername(), USER_PASSWORD)
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.expiresInSeconds").value(900))
                .andExpect(jsonPath("$.user.id").value(user.getId()))
                .andExpect(jsonPath("$.user.username").value(user.getUsername()))
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andReturn();

        String setCookie = loginResult.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        String rawRefreshToken = extractCookieValue(setCookie, REFRESH_COOKIE_NAME);
        assertThat(rawRefreshToken).isNotBlank();
        assertThat(loginResult.getResponse().getContentAsString()).doesNotContain(rawRefreshToken);
        assertThat(setCookie)
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=604800")
                .doesNotContain("Domain=");

        RefreshToken persistedToken = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(rawRefreshToken))
                .orElseThrow();
        assertThat(persistedToken.isRevoked()).isFalse();
        assertThat(persistedToken.getTokenHash()).isNotEqualTo(rawRefreshToken);

        Page<AuditLog> loginLogs = auditLogRepository.search(
                "IDENTITY", "LOGIN", user.getUsername(), PageRequest.of(0, 10)
        );
        assertThat(loginLogs.getContent()).isNotEmpty();
        assertThat(loginLogs.getContent()).allSatisfy(entry -> {
            assertThat(entry.getAfterState()).doesNotContain(rawRefreshToken);
            assertThat(entry.getAfterState()).doesNotContain(USER_PASSWORD);
        });

        JsonNode body = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        String accessToken = body.get("accessToken").asString();

        // /me must resolve identity solely from the authenticated JWT principal
        mockMvc.perform(get("/api/v1/auth/me")
                        .param("userId", "999999")
                        .header("X-User-Id", "999999")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(user.getId()))
                .andExpect(jsonPath("$.username").value(user.getUsername()))
                .andExpect(jsonPath("$.email").value(user.getEmail()));

        // Existing RBAC remains intact: MERCHANDISER lacks AUDIT_READ -> 403 ProblemDetail
        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"))
                .andExpect(jsonPath("$.title").value("Access Denied"))
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.timestamp").exists());

        // Unauthenticated /me returns consistent 401 ProblemDetail
        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    void loginShouldRejectInvalidCredentialsAndDisabledUserWithoutPersistingTokens() throws Exception {
        User activeUser = createTestUser("api_badcreds", true);
        User disabledUser = createTestUser("api_disabled", false);

        performLogin(activeUser.getUsername(), "WrongPassword#2026")
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        performLogin("nonexistent_" + UUID.randomUUID(), "WrongPassword#2026")
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.status").value(401));

        performLogin(disabledUser.getUsername(), USER_PASSWORD)
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        assertThat(refreshTokenRepository.findAllByUserId(activeUser.getId())).isEmpty();
        assertThat(refreshTokenRepository.findAllByUserId(disabledUser.getId())).isEmpty();
    }

    @Test
    void refreshRotationAndReuseDetectionShouldPersistRevocationInPostgresAcrossHttpRequests() throws Exception {
        User victim = createTestUser("api_reuse_victim", true);
        User otherUser = createTestUser("api_reuse_other", true);

        String session1Cookie = extractCookieValue(
                performLogin(victim.getUsername(), USER_PASSWORD).andExpect(status().isOk()).andReturn()
                        .getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );
        String session2Cookie = extractCookieValue(
                performLogin(victim.getUsername(), USER_PASSWORD).andExpect(status().isOk()).andReturn()
                        .getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );
        String otherUserCookie = extractCookieValue(
                performLogin(otherUser.getUsername(), USER_PASSWORD).andExpect(status().isOk()).andReturn()
                        .getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );

        // Rotate session 1 via HTTP
        MvcResult rotatedResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value(victim.getUsername()))
                .andReturn();

        String rotatedCookie = extractCookieValue(
                rotatedResult.getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );
        assertThat(rotatedCookie).isNotBlank().isNotEqualTo(session1Cookie);
        assertThat(rotatedResult.getResponse().getContentAsString()).doesNotContain(rotatedCookie);

        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(session1Cookie))
                .orElseThrow().isRevoked()).isTrue();
        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(rotatedCookie))
                .orElseThrow().isRevoked()).isFalse();

        // Replay already-rotated session 1 token via HTTP -> must return 401 and revoke ALL victim active sessions
        MvcResult reuseResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andReturn();

        assertThat(reuseResult.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0")
                .contains("Path=/api/v1/auth");

        List<RefreshToken> victimTokensAfterReuse = refreshTokenRepository.findAllByUserId(victim.getId());
        assertThat(victimTokensAfterReuse).hasSize(3);
        assertThat(victimTokensAfterReuse).allMatch(RefreshToken::isRevoked);

        // Other user's session must remain active
        RefreshToken otherToken = refreshTokenRepository
                .findByTokenHash(jwtTokenProvider.sha256Hex(otherUserCookie))
                .orElseThrow();
        assertThat(otherToken.isRevoked()).isFalse();

        // Audit log for reuse detection must be committed in PostgreSQL without leaking raw tokens
        Page<AuditLog> reuseLogs = auditLogRepository.search(
                "IDENTITY", "REFRESH_TOKEN_REUSE_DETECTED", victim.getUsername(), PageRequest.of(0, 10)
        );
        assertThat(reuseLogs.getContent()).isNotEmpty();
        assertThat(reuseLogs.getContent()).allSatisfy(entry -> {
            assertThat(entry.getAfterState()).doesNotContain(session1Cookie);
            assertThat(entry.getAfterState()).doesNotContain(rotatedCookie);
        });

        // Previously active rotated and session2 tokens are now rejected over HTTP
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, rotatedCookie)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session2Cookie)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refreshShouldRejectExpiredAndMissingCookiesOverHttp() throws Exception {
        User user = createTestUser("api_expired", true);
        String expiredRaw = jwtTokenProvider.generateOpaqueRefreshToken();
        refreshTokenRepository.save(RefreshToken.builder()
                .user(user)
                .tokenHash(jwtTokenProvider.sha256Hex(expiredRaw))
                .createdAt(Instant.now().minusSeconds(7200))
                .expiresAt(Instant.now().minusSeconds(60))
                .build());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401));

        MvcResult expiredResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, expiredRaw)))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andReturn();

        assertThat(expiredResult.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0")
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth");

        // Deactivated user's refresh token must also be rejected with 401 and cleared
        User disabledUser = createTestUser("api_refresh_disabled", false);
        String disabledRaw = jwtTokenProvider.generateOpaqueRefreshToken();
        refreshTokenRepository.save(RefreshToken.builder()
                .user(disabledUser)
                .tokenHash(jwtTokenProvider.sha256Hex(disabledRaw))
                .createdAt(Instant.now().minusSeconds(60))
                .expiresAt(Instant.now().plusSeconds(3600))
                .build());

        MvcResult disabledRefresh = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, disabledRaw)))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andReturn();

        assertThat(disabledRefresh.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0")
                .contains("Path=/api/v1/auth");
    }

    @Test
    void logoutShouldRevokeSessionClearCookieBeIdempotentAndCsrfShouldProtectActiveTokens() throws Exception {
        User user = createTestUser("api_logout", true);

        String session1Cookie = extractCookieValue(
                performLogin(user.getUsername(), USER_PASSWORD).andExpect(status().isOk()).andReturn()
                        .getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );
        String session2Cookie = extractCookieValue(
                performLogin(user.getUsername(), USER_PASSWORD).andExpect(status().isOk()).andReturn()
                        .getResponse().getHeader(HttpHeaders.SET_COOKIE),
                REFRESH_COOKIE_NAME
        );

        // Forged cross-origin logout MUST be rejected with 403 and leave session 1 active in PostgreSQL
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, "https://attacker.example")
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(403));

        // Missing CSRF header MUST be rejected with 403 and leave session 1 active in PostgreSQL
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(403));

        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(session1Cookie))
                .orElseThrow().isRevoked()).isFalse();

        // Legitimate logout revokes session 1 and clears cookie with matching attributes
        MvcResult logoutResult = mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isNoContent())
                .andReturn();

        assertThat(logoutResult.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("mepms_refresh_token=;")
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=0")
                .doesNotContain("Domain=");

        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(session1Cookie))
                .orElseThrow().isRevoked()).isTrue();
        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(session2Cookie))
                .orElseThrow().isRevoked()).isFalse();

        Page<AuditLog> logoutLogs = auditLogRepository.search(
                "IDENTITY", "LOGOUT", user.getUsername(), PageRequest.of(0, 10)
        );
        assertThat(logoutLogs.getContent()).hasSize(1);

        // Repeat logout with already-revoked cookie is safe and idempotent (does NOT kill session 2)
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isNoContent())
                .andExpect(header().exists(HttpHeaders.SET_COOKIE));

        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(session2Cookie))
                .orElseThrow().isRevoked()).isFalse();

        // Logout with missing cookie is safe and still clears cookie
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE))
                .andExpect(status().isNoContent())
                .andExpect(header().exists(HttpHeaders.SET_COOKIE));
    }

    private org.springframework.test.web.servlet.ResultActions performLogin(String username, String password)
            throws Exception {
        String payload = objectMapper.writeValueAsString(
                java.util.Map.of("username", username, "password", password)
        );
        return mockMvc.perform(post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload));
    }

    private static String extractCookieValue(String setCookieHeader, String cookieName) {
        assertThat(setCookieHeader).isNotNull();
        String prefix = cookieName + "=";
        int start = setCookieHeader.indexOf(prefix);
        assertThat(start).isGreaterThanOrEqualTo(0);
        int valueStart = start + prefix.length();
        int valueEnd = setCookieHeader.indexOf(';', valueStart);
        return valueEnd >= 0 ? setCookieHeader.substring(valueStart, valueEnd) : setCookieHeader.substring(valueStart);
    }

    private User createTestUser(String prefix, boolean active) {
        Role role = roleRepository.findByCode("MERCHANDISER")
                .orElseThrow(() -> new IllegalStateException("MERCHANDISER role must be seeded by Flyway V001"));
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        User user = User.builder()
                .username(prefix + "_" + suffix)
                .email(prefix + "_" + suffix + "@mepms.test")
                .fullName("API Test User " + prefix)
                .passwordHash(passwordEncoder.encode(USER_PASSWORD))
                .active(active)
                .roles(Set.of(role))
                .build();
        User saved = userRepository.save(user);
        createdUserIds.add(saved.getId());
        return saved;
    }
}
