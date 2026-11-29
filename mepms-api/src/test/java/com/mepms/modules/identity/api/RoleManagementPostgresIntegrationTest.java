package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.PermissionRepository;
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
class RoleManagementPostgresIntegrationTest {

    private static final String DEFAULT_PASSWORD = "RoleMgmt#Str0ng!2026";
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
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_id = ?", userId);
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
    void listRolesAndPermissionsShouldReturnSeededCatalogWithPaginationModuleFilterAndSafeSearch() throws Exception {
        User superAdmin = createPersistedUser("sa_rolelist", roleByCode("SUPER_ADMIN"));
        String token = accessTokenFor(superAdmin);

        // List seeded roles with pagination
        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("page", "0")
                        .param("size", "4")
                        .param("sort", "code,asc"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.totalElements").value(9))
                .andExpect(jsonPath("$.totalPages").value(3))
                .andExpect(jsonPath("$.content.length()").value(4))
                .andExpect(jsonPath("$.content[0].code").value("CUTTING_SUPERVISOR"))
                .andExpect(jsonPath("$.content[0].permissions").isArray());

        // Search roles by substring and verify LIKE wildcard escaping
        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", "SUPERVISOR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].code").value("CUTTING_SUPERVISOR"))
                .andExpect(jsonPath("$.content[1].code").value("SEWING_SUPERVISOR"));

        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Get single role by ID and 404 on unknown ID
        Role superAdminRole = roleByCode("SUPER_ADMIN");
        mockMvc.perform(get("/api/v1/roles/{id}", superAdminRole.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("SUPER_ADMIN"))
                .andExpect(jsonPath("$.permissions.length()").value(37));

        mockMvc.perform(get("/api/v1/roles/{id}", 999_999L)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // List all permissions (default size 50 covers all 37 seeded permissions across V002 + V003)
        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(37))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.content.length()").value(37));

        // Filter permissions by module (case-insensitive)
        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("module", "identity"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(4))
                .andExpect(jsonPath("$.content[0].code").value("ROLE_READ"))
                .andExpect(jsonPath("$.content[1].code").value("ROLE_WRITE"))
                .andExpect(jsonPath("$.content[2].code").value("USER_READ"))
                .andExpect(jsonPath("$.content[3].code").value("USER_WRITE"));

        // Filter permissions by module + search
        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("module", "IDENTITY")
                        .param("search", "write"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));

        // Arbitrary permission creation via POST MUST be rejected
        mockMvc.perform(post("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"code": "CUSTOM_PERM", "module": "IDENTITY", "description": "Not allowed"}
                                """))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void createAndUpdateRoleShouldPersistPermissionsRejectDuplicatesAndInvalidPermissionsAuditAndRefreshClaims()
            throws Exception {
        User superAdmin = createPersistedUser("sa_rolecrud", roleByCode("SUPER_ADMIN"));
        String adminToken = accessTokenFor(superAdmin);

        String roleCode = "FLOOR_AUDITOR_" + uniqueSuffix().toUpperCase();

        // Create role with lowercase code -> normalized to uppercase
        MvcResult createResult = mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", roleCode.toLowerCase(),
                                "name", "Floor Auditor",
                                "description", "Audits cutting and sewing",
                                "permissionCodes", List.of("CUTTING_READ", "SEWING_READ")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/roles/")))
                .andExpect(jsonPath("$.code").value(roleCode))
                .andExpect(jsonPath("$.name").value("Floor Auditor"))
                .andExpect(jsonPath("$.permissions[0]").value("CUTTING_READ"))
                .andExpect(jsonPath("$.permissions[1]").value("SEWING_READ"))
                .andReturn();

        long createdRoleId = objectMapper.readTree(createResult.getResponse().getContentAsString()).get("id").asLong();
        createdRoleIds.add(createdRoleId);

        // Verify CREATE audit log
        Page<AuditLog> createLogs = auditLogRepository.search(
                "IDENTITY", "CREATE", superAdmin.getUsername(), PageRequest.of(0, 10)
        );
        AuditLog createAudit = createLogs.getContent().stream()
                .filter(entry -> "Role".equals(entry.getEntityType()) && String.valueOf(createdRoleId).equals(entry.getEntityId()))
                .findFirst()
                .orElseThrow();
        assertThat(createAudit.getActorId()).isEqualTo(superAdmin.getId());
        assertThat(createAudit.getAfterState()).contains(roleCode).contains("CUTTING_READ").contains("SEWING_READ");

        // Duplicate role code -> 409 Conflict
        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", roleCode.toLowerCase(),
                                "name", "Duplicate Auditor",
                                "permissionCodes", List.of("CUTTING_READ")
                        ))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Invalid permission on create -> 422
        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "BAD_PERM_" + uniqueSuffix().toUpperCase(),
                                "name", "Bad Permission Role",
                                "permissionCodes", List.of("CUTTING_READ", "DOES_NOT_EXIST")
                        ))))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value(containsString("DOES_NOT_EXIST")));

        // Invalid permission on update -> 422
        mockMvc.perform(put("/api/v1/roles/{id}", createdRoleId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Floor Auditor",
                                "description", "Updated",
                                "permissionCodes", List.of("MADE_UP_PERM")
                        ))))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Assign role to a user and log in before updating role permissions
        Role createdRole = roleRepository.findById(createdRoleId).orElseThrow();
        User auditorUser = createPersistedUser("auditor_u", createdRole);
        String refreshCookie = loginAndExtractRefreshCookie(auditorUser.getUsername(), DEFAULT_PASSWORD);

        // Update role permissions -> QC_READ, REPORT_READ
        mockMvc.perform(put("/api/v1/roles/{id}", createdRoleId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Senior Quality Auditor",
                                "description", "Audits quality and reports",
                                "permissionCodes", List.of("QC_READ", "REPORT_READ")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(roleCode))
                .andExpect(jsonPath("$.name").value("Senior Quality Auditor"))
                .andExpect(jsonPath("$.permissions[0]").value("QC_READ"))
                .andExpect(jsonPath("$.permissions[1]").value("REPORT_READ"));

        // Verify PostgreSQL persistence and UPDATE audit log before/after permission sets
        Role reloaded = roleRepository.findById(createdRoleId).orElseThrow();
        assertThat(reloaded.getPermissions()).extracting(Permission::getCode)
                .containsExactlyInAnyOrder("QC_READ", "REPORT_READ");

        Page<AuditLog> updateLogs = auditLogRepository.search(
                "IDENTITY", "UPDATE", superAdmin.getUsername(), PageRequest.of(0, 10)
        );
        AuditLog updateAudit = updateLogs.getContent().stream()
                .filter(entry -> "Role".equals(entry.getEntityType()) && String.valueOf(createdRoleId).equals(entry.getEntityId()))
                .findFirst()
                .orElseThrow();
        assertThat(updateAudit.getActorId()).isEqualTo(superAdmin.getId());
        assertThat(updateAudit.getBeforeState()).contains("CUTTING_READ").contains("SEWING_READ");
        assertThat(updateAudit.getAfterState()).contains("QC_READ").contains("REPORT_READ");

        // Refreshing the auditor user's session picks up the updated role permissions
        MvcResult refreshResult = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie(REFRESH_COOKIE_NAME, refreshCookie)))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode refreshedBody = objectMapper.readTree(refreshResult.getResponse().getContentAsString());
        String refreshedAccessToken = refreshedBody.get("accessToken").asString();
        assertThat(jwtTokenProvider.parseAndValidate(refreshedAccessToken).permissions())
                .containsExactlyInAnyOrder("QC_READ", "REPORT_READ");
    }

    @Test
    void superAdminProtectionAndDelegatedRoleAdminBoundariesShouldBeEnforcedInPostgres() throws Exception {
        Role superAdminRole = roleByCode("SUPER_ADMIN");
        String originalDescription = superAdminRole.getDescription();
        Set<String> allSeededPermissionCodes = permissionRepository.findAllByOrderByModuleAscCodeAsc().stream()
                .map(Permission::getCode)
                .collect(java.util.stream.Collectors.toSet());

        Role delegatedRoleAdminRole = createCustomRole(
                "DELEGATED_ROLE_ADMIN_" + uniqueSuffix().toUpperCase(),
                Set.of("ROLE_READ", "ROLE_WRITE")
        );
        Role readOnlyRole = createCustomRole(
                "ROLE_VIEWER_" + uniqueSuffix().toUpperCase(),
                Set.of("ROLE_READ")
        );

        User superAdmin = createPersistedUser("sa_protect", superAdminRole);
        User delegatedRoleAdmin = createPersistedUser("del_radmin", delegatedRoleAdminRole);
        User roleViewer = createPersistedUser("role_viewer", readOnlyRole);
        User merchandiser = createPersistedUser("merch_no_role", roleByCode("MERCHANDISER"));

        String superAdminToken = accessTokenFor(superAdmin);
        String delegatedToken = accessTokenFor(delegatedRoleAdmin);
        String viewerToken = accessTokenFor(roleViewer);
        String merchToken = accessTokenFor(merchandiser);

        try {
            // 1. SUPER_ADMIN CANNOT remove critical permissions from SUPER_ADMIN role
            Set<String> missingRoleWrite = new HashSet<>(allSeededPermissionCodes);
            missingRoleWrite.remove("ROLE_WRITE");
            mockMvc.perform(put("/api/v1/roles/{id}", superAdminRole.getId())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", superAdminRole.getName(),
                                    "description", originalDescription,
                                    "permissionCodes", missingRoleWrite
                            ))))
                    .andExpect(status().is(422))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.detail").value(containsString("ROLE_WRITE")));

            mockMvc.perform(put("/api/v1/roles/{id}", superAdminRole.getId())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", superAdminRole.getName(),
                                    "description", originalDescription,
                                    "permissionCodes", List.of()
                            ))))
                    .andExpect(status().is(422))
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            assertThat(roleRepository.findById(superAdminRole.getId()).orElseThrow().getPermissions())
                    .hasSize(37);

            // 2. SUPER_ADMIN CAN update SUPER_ADMIN role when retaining all critical permissions
            mockMvc.perform(put("/api/v1/roles/{id}", superAdminRole.getId())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", superAdminRole.getName(),
                                    "description", "Full system administration access (verified)",
                                    "permissionCodes", allSeededPermissionCodes
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.description").value("Full system administration access (verified)"));

            // 3. Delegated ROLE_ADMIN CAN create/update an operational role
            String opRoleCode = "OP_VIEWER_" + uniqueSuffix().toUpperCase();
            MvcResult opCreated = mockMvc.perform(post("/api/v1/roles")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "code", opRoleCode,
                                    "name", "Operational Viewer",
                                    "description", "Read-only order visibility",
                                    "permissionCodes", List.of("ORDER_READ", "REPORT_READ")
                            ))))
                    .andExpect(status().isCreated())
                    .andReturn();
            long opRoleId = objectMapper.readTree(opCreated.getResponse().getContentAsString()).get("id").asLong();
            createdRoleIds.add(opRoleId);

            // 4. Delegated ROLE_ADMIN CANNOT modify SUPER_ADMIN role (403)
            mockMvc.perform(put("/api/v1/roles/{id}", superAdminRole.getId())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", "Hijacked Admin",
                                    "description", "Should fail",
                                    "permissionCodes", allSeededPermissionCodes
                            ))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            // 5. Delegated ROLE_ADMIN CANNOT create a role with USER_WRITE or ROLE_WRITE (403)
            mockMvc.perform(post("/api/v1/roles")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "code", "SHADOW_ADMIN_" + uniqueSuffix().toUpperCase(),
                                    "name", "Shadow Admin",
                                    "permissionCodes", List.of("USER_WRITE")
                            ))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            // 6. Delegated ROLE_ADMIN CANNOT escalate an operational role to USER_WRITE or modify own elevated role (403)
            mockMvc.perform(put("/api/v1/roles/{id}", opRoleId)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", "Operational Viewer",
                                    "description", "Trying escalation",
                                    "permissionCodes", List.of("ORDER_READ", "USER_WRITE")
                            ))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(put("/api/v1/roles/{id}", delegatedRoleAdminRole.getId())
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + delegatedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "name", "Self Escalation",
                                    "description", "Trying self edit",
                                    "permissionCodes", List.of("ROLE_READ", "ROLE_WRITE", "ORDER_READ")
                            ))))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            // 7. ROLE_READ-only user can list roles & permissions, but gets 403 on write endpoints
            mockMvc.perform(get("/api/v1/roles")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/v1/permissions")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken))
                    .andExpect(status().isOk());
            mockMvc.perform(post("/api/v1/roles")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + viewerToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "code", "NO_WRITE_" + uniqueSuffix().toUpperCase(),
                                    "name", "Blocked Role",
                                    "permissionCodes", List.of("ORDER_READ")
                            ))))
                    .andExpect(status().isForbidden());

            // 8. User without ROLE_READ gets 403 on all role & permission endpoints
            mockMvc.perform(get("/api/v1/roles")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/v1/permissions")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + merchToken))
                    .andExpect(status().isForbidden());
        } finally {
            // Restore original SUPER_ADMIN description cleanly
            jdbcTemplate.update("UPDATE roles SET description = ? WHERE id = ?", originalDescription, superAdminRole.getId());
        }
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

    private User createPersistedUser(String prefix, Role... roles) {
        String suffix = uniqueSuffix();
        User saved = userRepository.saveAndFlush(User.builder()
                .username(prefix + "_" + suffix)
                .email(prefix + "_" + suffix + "@mepms.test")
                .fullName("Test User " + prefix)
                .passwordHash(passwordEncoder.encode(DEFAULT_PASSWORD))
                .active(true)
                .roles(new HashSet<>(List.of(roles)))
                .build());
        createdUserIds.add(saved.getId());
        return saved;
    }

    private static String uniqueSuffix() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8);
    }
}
