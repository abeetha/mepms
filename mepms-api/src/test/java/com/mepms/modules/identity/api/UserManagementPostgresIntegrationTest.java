package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.audit.AuditLog;
import com.mepms.common.audit.AuditLogRepository;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.modules.identity.application.MepmsUserDetailsService;
import com.mepms.modules.identity.domain.Permission;
import com.mepms.modules.identity.domain.RefreshToken;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.PermissionRepository;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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
class UserManagementPostgresIntegrationTest {

    private static final String DEFAULT_PASSWORD = "UserMgmt#Str0ng!2026";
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
    private PermissionRepository permissionRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final List<Long> createdUserIds = new ArrayList<>();
    private final List<Long> createdRoleIds = new ArrayList<>();

    @AfterEach
    void cleanUpTestData() {
        for (Long userId : createdUserIds) {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_id = ? OR (entity_type = 'User' AND entity_id = ?)", userId, String.valueOf(userId));
            jdbcTemplate.update("DELETE FROM refresh_tokens WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", userId);
        }
        createdUserIds.clear();

        for (Long roleId : createdRoleIds) {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE entity_type = 'Role' AND entity_id = ?", String.valueOf(roleId));
            jdbcTemplate.update("DELETE FROM user_roles WHERE role_id = ?", roleId);
            jdbcTemplate.update("DELETE FROM role_permissions WHERE role_id = ?", roleId);
            jdbcTemplate.update("DELETE FROM roles WHERE id = ?", roleId);
        }
        createdRoleIds.clear();
    }

    @Test
    void createGetAndHashPasswordShouldPersistUserRecordAuditAndNeverLeakPasswordHash() throws Exception {
        User superAdmin = createPersistedUser("sa_create", true, roleByCode("SUPER_ADMIN"));
        String token = accessTokenFor(superAdmin);

        String suffix = uniqueSuffix();
        String rawPassword = "CreatedPass#2026!Safe";
        String username = "new_planner_" + suffix;
        String email = "New_Planner_" + suffix + "@MEPMS.TEST";

        MvcResult createResult = mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "email", email,
                                "password", rawPassword,
                                "fullName", "New Planner User",
                                "roleCodes", List.of("PLANNER", "MERCHANDISER")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/users/")))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.username").value(username))
                .andExpect(jsonPath("$.email").value(email.toLowerCase()))
                .andExpect(jsonPath("$.fullName").value("New Planner User"))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.roles[0]").value("MERCHANDISER"))
                .andExpect(jsonPath("$.roles[1]").value("PLANNER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andReturn();

        JsonNode createdBody = objectMapper.readTree(createResult.getResponse().getContentAsString());
        long createdId = createdBody.get("id").asLong();
        createdUserIds.add(createdId);

        assertThat(createResult.getResponse().getContentAsString()).doesNotContain(rawPassword);

        // Verify real PostgreSQL persistence and BCrypt password hashing
        User persisted = userRepository.findById(createdId).orElseThrow();
        assertThat(persisted.getPasswordHash())
                .isNotEqualTo(rawPassword)
                .startsWith("$2a$12$");
        assertThat(passwordEncoder.matches(rawPassword, persisted.getPasswordHash())).isTrue();
        assertThat(persisted.getRoles()).extracting(Role::getCode)
                .containsExactlyInAnyOrder("MERCHANDISER", "PLANNER");

        // Verify GET /api/v1/users/{id} returns profile without passwordHash
        MvcResult getResult = mockMvc.perform(get("/api/v1/users/{id}", createdId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.id").value(createdId))
                .andExpect(jsonPath("$.username").value(username))
                .andExpect(jsonPath("$.roles[0]").value("MERCHANDISER"))
                .andExpect(jsonPath("$.roles[1]").value("PLANNER"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();
        assertThat(getResult.getResponse().getContentAsString()).doesNotContain(persisted.getPasswordHash());

        // Verify created user can authenticate via /api/v1/auth/login
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", rawPassword
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(username));

        // Verify audit record persisted with actorId, actorUsername, and zero secret leakage
        Page<AuditLog> createLogs = auditLogRepository.search(
                "IDENTITY", "CREATE", superAdmin.getUsername(), PageRequest.of(0, 10)
        );
        AuditLog logEntry = createLogs.getContent().stream()
                .filter(entry -> "User".equals(entry.getEntityType()) && String.valueOf(createdId).equals(entry.getEntityId()))
                .findFirst()
                .orElseThrow();
        assertThat(logEntry.getActorId()).isEqualTo(superAdmin.getId());
        assertThat(logEntry.getActorUsername()).isEqualTo(superAdmin.getUsername());
        assertThat(logEntry.getBeforeState()).isNull();
        assertThat(logEntry.getAfterState())
                .contains(username)
                .contains("PLANNER")
                .doesNotContain(rawPassword)
                .doesNotContain(persisted.getPasswordHash());
    }

    @Test
    void createAndUpdateShouldRejectDuplicateUsernameEmailNonexistentRoleAndMissingUser() throws Exception {
        User superAdmin = createPersistedUser("sa_dup", true, roleByCode("SUPER_ADMIN"));
        User existing1 = createPersistedUser("dup_one", true, roleByCode("MERCHANDISER"));
        User existing2 = createPersistedUser("dup_two", true, roleByCode("PLANNER"));
        String token = accessTokenFor(superAdmin);

        // Duplicate username (case-insensitive) -> 409 Conflict
        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", existing1.getUsername().toUpperCase(),
                                "email", "unique_" + uniqueSuffix() + "@mepms.test",
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Duplicate Username",
                                "roleCodes", List.of("MERCHANDISER")
                        ))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/conflict"))
                .andExpect(jsonPath("$.status").value(409));

        // Duplicate email (case-insensitive) -> 409 Conflict
        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "unique_user_" + uniqueSuffix(),
                                "email", existing1.getEmail().toUpperCase(),
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Duplicate Email",
                                "roleCodes", List.of("MERCHANDISER")
                        ))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(409));

        // Nonexistent role -> 422
        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "badrole_" + uniqueSuffix(),
                                "email", "badrole_" + uniqueSuffix() + "@mepms.test",
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Bad Role User",
                                "roleCodes", List.of("NON_EXISTENT_ROLE")
                        ))))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/business-rule"));

        // Update with another user's email -> 409 Conflict
        mockMvc.perform(put("/api/v1/users/{id}", existing1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", existing2.getEmail().toUpperCase(),
                                "fullName", "Updated Name",
                                "roleCodes", List.of("MERCHANDISER")
                        ))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Update keeping own email (different case) -> 200 OK
        mockMvc.perform(put("/api/v1/users/{id}", existing1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", existing1.getEmail().toUpperCase(),
                                "fullName", "Updated Same Email",
                                "roleCodes", List.of("MERCHANDISER")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(existing1.getEmail().toLowerCase()))
                .andExpect(jsonPath("$.fullName").value("Updated Same Email"));

        // Missing user ID -> 404 Not Found
        mockMvc.perform(get("/api/v1/users/{id}", 999_999L)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/not-found"));
    }

    @Test
    void listUsersShouldSupportPaginationActiveFilterSafeWildcardSearchAndStableSorting() throws Exception {
        User superAdmin = createPersistedUser("sa_list", true, roleByCode("SUPER_ADMIN"));
        String token = accessTokenFor(superAdmin);

        String tag = "flt" + uniqueSuffix();
        User u1 = createExactUser(tag + "alpha", tag + ".alpha@mepms.test", "Alpha User", true, roleByCode("PLANNER"));
        User u2 = createExactUser(tag + "beta", tag + ".beta@mepms.test", "Beta User", true, roleByCode("MERCHANDISER"));
        User u3 = createExactUser(tag + "gamma", tag + ".gamma@mepms.test", "Gamma User", false, roleByCode("QC_INSPECTOR"));
        User u4 = createExactUser(tag + "_under", tag + ".under@mepms.test", "Under User", true, roleByCode("STORE_KEEPER"));

        // Filter by search tag + active=true with stable sort username,asc and page size 2
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", tag)
                        .param("active", "true")
                        .param("page", "0")
                        .param("size", "2")
                        .param("sort", "username,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.first").value(true))
                .andExpect(jsonPath("$.last").value(false))
                .andExpect(jsonPath("$.content.length()").value(2));

        // Page 1 returns the remaining 1 active user
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", tag)
                        .param("active", "true")
                        .param("page", "1")
                        .param("size", "2")
                        .param("sort", "username,asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.first").value(false))
                .andExpect(jsonPath("$.last").value(true))
                .andExpect(jsonPath("$.content.length()").value(1));

        // Filter active=false returns only gamma
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", tag)
                        .param("active", "false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(u3.getId()));

        // Search by email substring
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", tag + ".beta@mepms"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(u2.getId()));

        // LIKE wildcard '%' MUST be escaped (does NOT match all users)
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // LIKE wildcard '_' MUST be escaped (matches tag + "_under", NOT tag + "alpha")
        MvcResult underscoreSearch = mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", tag + "_"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(u4.getId()))
                .andReturn();
        assertThat(underscoreSearch.getResponse().getContentAsString()).doesNotContain(u1.getUsername());

        // Reject invalid pagination & disallowed sort field
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("sort", "passwordHash,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void updateUserShouldUpdateProfileRolesPasswordRevokeSessionsAndRecordAuditLog() throws Exception {
        User superAdmin = createPersistedUser("sa_upd", true, roleByCode("SUPER_ADMIN"));
        User target = createPersistedUser("upd_target", true, roleByCode("MERCHANDISER"));
        String adminToken = accessTokenFor(superAdmin);

        // Target logs in to establish an active refresh token
        String sessionCookie = loginAndExtractRefreshCookie(target.getUsername(), DEFAULT_PASSWORD);
        String newPassword = "RotatedUserPass#2026!";
        String newEmail = "updated_" + uniqueSuffix() + "@mepms.test";

        MvcResult updateResult = mockMvc.perform(put("/api/v1/users/{id}", target.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", newEmail,
                                "fullName", "Updated Target User",
                                "newPassword", newPassword,
                                "roleCodes", List.of("PLANNER", "QC_INSPECTOR")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(newEmail))
                .andExpect(jsonPath("$.fullName").value("Updated Target User"))
                .andExpect(jsonPath("$.roles[0]").value("PLANNER"))
                .andExpect(jsonPath("$.roles[1]").value("QC_INSPECTOR"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();

        assertThat(updateResult.getResponse().getContentAsString()).doesNotContain(newPassword);

        // Verify password updated and old refresh token revoked in PostgreSQL
        User reloaded = userRepository.findById(target.getId()).orElseThrow();
        assertThat(passwordEncoder.matches(newPassword, reloaded.getPasswordHash())).isTrue();
        assertThat(passwordEncoder.matches(DEFAULT_PASSWORD, reloaded.getPasswordHash())).isFalse();
        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(sessionCookie))
                .orElseThrow().isRevoked()).isTrue();

        // Verify audit log recorded before/after roles without leaking password
        Page<AuditLog> updateLogs = auditLogRepository.search(
                "IDENTITY", "UPDATE", superAdmin.getUsername(), PageRequest.of(0, 10)
        );
        AuditLog logEntry = updateLogs.getContent().stream()
                .filter(entry -> "User".equals(entry.getEntityType()) && String.valueOf(target.getId()).equals(entry.getEntityId()))
                .findFirst()
                .orElseThrow();
        assertThat(logEntry.getActorId()).isEqualTo(superAdmin.getId());
        assertThat(logEntry.getBeforeState()).contains("MERCHANDISER");
        assertThat(logEntry.getAfterState())
                .contains("PLANNER")
                .contains("QC_INSPECTOR")
                .contains(newEmail)
                .doesNotContain(newPassword)
                .doesNotContain(reloaded.getPasswordHash());
    }

    @Test
    void deactivateAndReactivateUserShouldRevokeAllActiveRefreshTokensBlockAuthAndAudit() throws Exception {
        User superAdmin = createPersistedUser("sa_status", true, roleByCode("SUPER_ADMIN"));
        User target = createPersistedUser("status_target", true, roleByCode("MERCHANDISER"));
        User unaffected = createPersistedUser("status_other", true, roleByCode("PLANNER"));
        String adminToken = accessTokenFor(superAdmin);

        // Establish 2 active sessions for target and 1 active session for unaffected user
        String session1Cookie = loginAndExtractRefreshCookie(target.getUsername(), DEFAULT_PASSWORD);
        String session2Cookie = loginAndExtractRefreshCookie(target.getUsername(), DEFAULT_PASSWORD);
        String otherUserCookie = loginAndExtractRefreshCookie(unaffected.getUsername(), DEFAULT_PASSWORD);

        assertThat(refreshTokenRepository.findAllByUserId(target.getId())).hasSize(2)
                .allMatch(rt -> !rt.isRevoked());

        // Deactivate target user
        mockMvc.perform(patch("/api/v1/users/{id}/status", target.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(target.getId()))
                .andExpect(jsonPath("$.active").value(false));

        // Verify directly in PostgreSQL: ALL target refresh tokens revoked, other user untouched
        List<RefreshToken> targetTokensAfter = refreshTokenRepository.findAllByUserId(target.getId());
        assertThat(targetTokensAfter).hasSize(2).allMatch(RefreshToken::isRevoked);
        assertThat(refreshTokenRepository.findByTokenHash(jwtTokenProvider.sha256Hex(otherUserCookie))
                .orElseThrow().isRevoked()).isFalse();

        // Both refresh attempts and new login MUST fail with 401
        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session1Cookie)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, session2Cookie)))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", target.getUsername(),
                                "password", DEFAULT_PASSWORD
                        ))))
                .andExpect(status().isUnauthorized());

        // Verify STATUS_CHANGE audit record captured revocation count
        Page<AuditLog> statusLogs = auditLogRepository.search(
                "IDENTITY", "STATUS_CHANGE", superAdmin.getUsername(), PageRequest.of(0, 10)
        );
        AuditLog deactivateAudit = statusLogs.getContent().stream()
                .filter(entry -> "User".equals(entry.getEntityType()) && String.valueOf(target.getId()).equals(entry.getEntityId()))
                .findFirst()
                .orElseThrow();
        assertThat(deactivateAudit.getActorId()).isEqualTo(superAdmin.getId());
        JsonNode beforeJson = objectMapper.readTree(deactivateAudit.getBeforeState());
        JsonNode afterJson = objectMapper.readTree(deactivateAudit.getAfterState());
        assertThat(beforeJson.get("active").asBoolean()).isTrue();
        assertThat(afterJson.get("active").asBoolean()).isFalse();
        assertThat(afterJson.get("revokedRefreshTokens").asInt()).isEqualTo(2);

        // Reactivate user and verify login succeeds again
        mockMvc.perform(patch("/api/v1/users/{id}/status", target.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", target.getUsername(),
                                "password", DEFAULT_PASSWORD
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(target.getUsername()));
    }

    @Test
    void administrativeSecurityRulesShouldPreventSelfDeactivationProtectLastSuperAdminAndBlockPrivilegeEscalation()
            throws Exception {
        assertThat(userRepository.countActiveUsersByRoleCode("SUPER_ADMIN")).isZero();

        Role superAdminRole = roleByCode("SUPER_ADMIN");
        Role merchandiserRole = roleByCode("MERCHANDISER");
        Role delegatedUserAdminRole = createCustomRole(
                "USER_ADMIN_" + uniqueSuffix().toUpperCase(),
                Set.of("USER_READ", "USER_WRITE", "ROLE_READ")
        );
        Role delegatedRoleAdminRole = createCustomRole(
                "ROLE_ADMIN_" + uniqueSuffix().toUpperCase(),
                Set.of("ROLE_READ", "ROLE_WRITE")
        );

        User admin1 = createPersistedUser("sa_one", true, superAdminRole);
        User admin2 = createPersistedUser("sa_two", true, superAdminRole);
        User delegatedUserAdmin = createPersistedUser("del_uadmin", true, delegatedUserAdminRole);
        User ordinaryUser = createPersistedUser("ord_merch", true, merchandiserRole);

        String admin1Token = accessTokenFor(admin1);
        String admin2Token = accessTokenFor(admin2);
        String delegatedToken = accessTokenFor(delegatedUserAdmin);
        String ordinaryToken = accessTokenFor(ordinaryUser);

        // 1. Self-deactivation MUST be blocked even when another active SUPER_ADMIN exists
        mockMvc.perform(patch("/api/v1/users/{id}/status", admin1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value(containsString("own account")));
        assertThat(userRepository.findById(admin1.getId()).orElseThrow().isActive()).isTrue();

        // 2. Admin1 CAN deactivate Admin2 because 2 active SUPER_ADMINs exist
        mockMvc.perform(patch("/api/v1/users/{id}/status", admin2.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
        assertThat(userRepository.countActiveUsersByRoleCode("SUPER_ADMIN")).isEqualTo(1L);

        // 3. Last active SUPER_ADMIN protection: removing SUPER_ADMIN role from Admin1 MUST be rejected (422)
        mockMvc.perform(put("/api/v1/users/{id}", admin1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", admin1.getEmail(),
                                "fullName", admin1.getFullName(),
                                "roleCodes", List.of("PLANNER")
                        ))))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value(containsString("last active SUPER_ADMIN")));
        assertThat(userRepository.findById(admin1.getId()).orElseThrow().getRoles())
                .extracting(Role::getCode).contains("SUPER_ADMIN");

        // 4. Last active SUPER_ADMIN protection: another actor (admin2's pre-deactivation token) CANNOT deactivate Admin1
        mockMvc.perform(patch("/api/v1/users/{id}/status", admin1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + admin2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value(containsString("last active SUPER_ADMIN")));
        assertThat(userRepository.findById(admin1.getId()).orElseThrow().isActive()).isTrue();

        // 5. Delegated USER_ADMIN CAN create and manage ordinary operational users
        String createdOpUsername = "op_by_del_" + uniqueSuffix();
        MvcResult createdOp = mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", createdOpUsername,
                                "email", createdOpUsername + "@mepms.test",
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Operational User",
                                "roleCodes", List.of("PLANNER")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        createdUserIds.add(objectMapper.readTree(createdOp.getResponse().getContentAsString()).get("id").asLong());

        // 6. Privilege escalation defenses: delegated USER_ADMIN CANNOT assign SUPER_ADMIN or elevated roles
        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "esc_sa_" + uniqueSuffix(),
                                "email", "esc_sa_" + uniqueSuffix() + "@mepms.test",
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Escalated SA",
                                "roleCodes", List.of("SUPER_ADMIN")
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "esc_radmin_" + uniqueSuffix(),
                                "email", "esc_radmin_" + uniqueSuffix() + "@mepms.test",
                                "password", DEFAULT_PASSWORD,
                                "fullName", "Escalated Role Admin",
                                "roleCodes", List.of(delegatedRoleAdminRole.getCode())
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Delegated USER_ADMIN CANNOT elevate an existing ordinary user to SUPER_ADMIN
        mockMvc.perform(put("/api/v1/users/{id}", ordinaryUser.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", ordinaryUser.getEmail(),
                                "fullName", ordinaryUser.getFullName(),
                                "roleCodes", List.of("MERCHANDISER", "SUPER_ADMIN")
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Delegated USER_ADMIN CANNOT tamper with SUPER_ADMIN account (password reset or deactivation)
        mockMvc.perform(put("/api/v1/users/{id}", admin1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", admin1.getEmail(),
                                "fullName", admin1.getFullName(),
                                "newPassword", "HijackedPass#2026!",
                                "roleCodes", List.of("MERCHANDISER")
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(patch("/api/v1/users/{id}/status", admin1.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Delegated USER_ADMIN CANNOT self-deactivate
        mockMvc.perform(patch("/api/v1/users/{id}/status", delegatedUserAdmin.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // 7. Ordinary MERCHANDISER is rejected with 403 on user endpoints
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ordinaryToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    private String loginAndExtractRefreshCookie(String username, String password) throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", username,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();

        String setCookie = loginResult.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie).isNotNull();
        String prefix = REFRESH_COOKIE_NAME + "=";
        int start = setCookie.indexOf(prefix);
        assertThat(start).isGreaterThanOrEqualTo(0);
        int valueStart = start + prefix.length();
        int valueEnd = setCookie.indexOf(';', valueStart);
        return valueEnd >= 0 ? setCookie.substring(valueStart, valueEnd) : setCookie.substring(valueStart);
    }

    private String accessTokenFor(User user) {
        return jwtTokenProvider.generateAccessToken(MepmsUserDetailsService.toPrincipal(user));
    }

    private Role roleByCode(String code) {
        return roleRepository.findByCode(code)
                .orElseThrow(() -> new IllegalStateException("Expected seeded role: " + code));
    }

    private Role createCustomRole(String code, Set<String> permissionCodes) {
        Set<Permission> permissions = new HashSet<>(permissionRepository.findByCodeIn(permissionCodes));
        assertThat(permissions).hasSize(permissionCodes.size());
        Role saved = roleRepository.saveAndFlush(Role.builder()
                .code(code)
                .name("Custom " + code)
                .description("Test custom role")
                .permissions(permissions)
                .build());
        createdRoleIds.add(saved.getId());
        return saved;
    }

    private User createPersistedUser(String prefix, boolean active, Role... roles) {
        String suffix = uniqueSuffix();
        return createExactUser(
                prefix + "_" + suffix,
                prefix + "_" + suffix + "@mepms.test",
                "Test User " + prefix,
                active,
                roles
        );
    }

    private User createExactUser(String username, String email, String fullName, boolean active, Role... roles) {
        User saved = userRepository.saveAndFlush(User.builder()
                .username(username)
                .email(email)
                .fullName(fullName)
                .passwordHash(passwordEncoder.encode(DEFAULT_PASSWORD))
                .active(active)
                .roles(new HashSet<>(List.of(roles)))
                .build());
        createdUserIds.add(saved.getId());
        return saved;
    }

    private static String uniqueSuffix() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }
}
