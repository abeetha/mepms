package com.mepms.modules.masterdata.api;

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
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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
import tools.jackson.databind.ObjectMapper;

@EnabledIfPostgresAvailable
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ReferenceDataPostgresIntegrationTest {

    private static final String DEFAULT_PASSWORD = "MasterData#Str0ng!2026";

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
    private AuditLogRepository auditLogRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final List<Long> createdUserIds = new ArrayList<>();
    private final List<Long> createdUomIds = new ArrayList<>();
    private final List<Long> createdProductCategoryIds = new ArrayList<>();
    private final List<Long> createdMaterialCategoryIds = new ArrayList<>();
    private final List<Long> createdColorIds = new ArrayList<>();
    private final List<Long> createdSizeIds = new ArrayList<>();

    @AfterEach
    void cleanUpTestData() {
        for (Long id : createdUomIds) {
            jdbcTemplate.update("DELETE FROM units_of_measurement WHERE id = ?", id);
        }
        createdUomIds.clear();

        for (Long id : createdProductCategoryIds) {
            jdbcTemplate.update("DELETE FROM product_categories WHERE id = ?", id);
        }
        createdProductCategoryIds.clear();

        for (Long id : createdMaterialCategoryIds) {
            jdbcTemplate.update("DELETE FROM material_categories WHERE id = ?", id);
        }
        createdMaterialCategoryIds.clear();

        for (Long id : createdColorIds) {
            jdbcTemplate.update("DELETE FROM colors WHERE id = ?", id);
        }
        createdColorIds.clear();

        for (Long id : createdSizeIds) {
            jdbcTemplate.update("DELETE FROM sizes WHERE id = ?", id);
        }
        createdSizeIds.clear();

        for (Long userId : createdUserIds) {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_id = ?", userId);
            jdbcTemplate.update("DELETE FROM refresh_tokens WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM user_roles WHERE user_id = ?", userId);
            jdbcTemplate.update("DELETE FROM users WHERE id = ?", userId);
        }
        createdUserIds.clear();
    }

    @Test
    void flywayV003ShouldSeedPermissionsAndRoleGrantsCorrectly() {
        Role superAdmin = roleByCode("SUPER_ADMIN");
        Role storeKeeper = roleByCode("STORE_KEEPER");
        Role merchandiser = roleByCode("MERCHANDISER");
        Role cuttingSupervisor = roleByCode("CUTTING_SUPERVISOR");

        assertThat(superAdmin.getPermissions())
                .extracting(Permission::getCode)
                .contains("SUPPLIER_READ", "SUPPLIER_WRITE", "MASTER_DATA_READ", "MASTER_DATA_WRITE");

        assertThat(storeKeeper.getPermissions())
                .extracting(Permission::getCode)
                .contains("MASTER_DATA_READ", "SUPPLIER_READ", "SUPPLIER_WRITE")
                .doesNotContain("MASTER_DATA_WRITE");

        assertThat(merchandiser.getPermissions())
                .extracting(Permission::getCode)
                .contains("MASTER_DATA_READ", "SUPPLIER_READ")
                .doesNotContain("MASTER_DATA_WRITE", "SUPPLIER_WRITE");

        assertThat(cuttingSupervisor.getPermissions())
                .extracting(Permission::getCode)
                .contains("MASTER_DATA_READ")
                .doesNotContain("MASTER_DATA_WRITE", "SUPPLIER_READ", "SUPPLIER_WRITE");
    }

    @Test
    void unitsOfMeasurementLifecycleShouldPersistFilterSearchRejectDuplicatesAndAudit() throws Exception {
        User superAdmin = createPersistedUser("sa_uom", roleByCode("SUPER_ADMIN"));
        User merchandiser = createPersistedUser("merch_uom", roleByCode("MERCHANDISER"));
        String adminToken = accessTokenFor(superAdmin);
        String readOnlyToken = accessTokenFor(merchandiser);
        String suffix = uniqueSuffix();

        // Create UoM (code normalized to uppercase)
        MvcResult createResult = mockMvc.perform(post("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "mtr_" + suffix,
                                "name", "Meter " + suffix,
                                "symbol", "m",
                                "category", "LENGTH",
                                "decimalPrecision", 2,
                                "description", "Metric fabric length"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/units-of-measurement/")))
                .andExpect(jsonPath("$.code").value("MTR_" + suffix))
                .andExpect(jsonPath("$.name").value("Meter " + suffix))
                .andExpect(jsonPath("$.decimalPrecision").value(2))
                .andExpect(jsonPath("$.active").value(true))
                .andReturn();

        long uomId = extractId(createResult);
        createdUomIds.add(uomId);

        // Duplicate code (case-insensitive) -> 409
        mockMvc.perform(post("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "MTR_" + suffix,
                                "name", "Another Meter " + suffix,
                                "symbol", "m2",
                                "category", "LENGTH",
                                "decimalPrecision", 2
                        ))))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Duplicate name (case-insensitive) -> 409
        mockMvc.perform(post("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "MTR2_" + suffix,
                                "name", ("meter " + suffix).toUpperCase(),
                                "symbol", "m",
                                "category", "LENGTH",
                                "decimalPrecision", 2
                        ))))
                .andExpect(status().isConflict());

        // Read-only operational user can list & filter, but cannot write
        mockMvc.perform(get("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .param("search", suffix)
                        .param("category", "length")
                        .param("active", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(uomId));

        // Escaped wildcard search returns 0
        mockMvc.perform(get("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .param("search", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Update UoM
        mockMvc.perform(put("/api/v1/units-of-measurement/{id}", uomId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Linear Meter " + suffix,
                                "symbol", "lm",
                                "category", "LENGTH",
                                "decimalPrecision", 3,
                                "description", "Updated fabric unit"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("MTR_" + suffix))
                .andExpect(jsonPath("$.name").value("Linear Meter " + suffix))
                .andExpect(jsonPath("$.decimalPrecision").value(3));

        // Deactivate UoM
        mockMvc.perform(patch("/api/v1/units-of-measurement/{id}/status", uomId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        // Verify CREATE, UPDATE, STATUS_CHANGE audit logs exist
        assertAuditActionRecorded(superAdmin, "UnitOfMeasurement", uomId, "CREATE");
        assertAuditActionRecorded(superAdmin, "UnitOfMeasurement", uomId, "UPDATE");
        assertAuditActionRecorded(superAdmin, "UnitOfMeasurement", uomId, "STATUS_CHANGE");
    }

    @Test
    void productAndMaterialCategoriesLifecycleShouldSupportFilteringAndAuditing() throws Exception {
        User superAdmin = createPersistedUser("sa_cat", roleByCode("SUPER_ADMIN"));
        String adminToken = accessTokenFor(superAdmin);
        String suffix = uniqueSuffix();

        // Product Category
        MvcResult pcCreate = mockMvc.perform(post("/api/v1/product-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "polo_" + suffix,
                                "name", "Polo Shirt " + suffix,
                                "description", "Knitted collared polo"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("POLO_" + suffix))
                .andReturn();
        long pcId = extractId(pcCreate);
        createdProductCategoryIds.add(pcId);

        mockMvc.perform(put("/api/v1/product-categories/{id}", pcId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Pique Polo " + suffix,
                                "description", "Updated polo category"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Pique Polo " + suffix));

        mockMvc.perform(patch("/api/v1/product-categories/{id}/status", pcId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        assertAuditActionRecorded(superAdmin, "ProductCategory", pcId, "CREATE");
        assertAuditActionRecorded(superAdmin, "ProductCategory", pcId, "UPDATE");
        assertAuditActionRecorded(superAdmin, "ProductCategory", pcId, "STATUS_CHANGE");

        // Material Categories (FABRIC + TRIM)
        MvcResult fabricCreate = mockMvc.perform(post("/api/v1/material-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "knit_" + suffix,
                                "name", "Knitted Fabric " + suffix,
                                "materialType", "FABRIC"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.materialType").value("FABRIC"))
                .andReturn();
        long fabricCatId = extractId(fabricCreate);
        createdMaterialCategoryIds.add(fabricCatId);

        MvcResult trimCreate = mockMvc.perform(post("/api/v1/material-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "zip_" + suffix,
                                "name", "Metal Zippers " + suffix,
                                "materialType", "TRIM"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.materialType").value("TRIM"))
                .andReturn();
        long trimCatId = extractId(trimCreate);
        createdMaterialCategoryIds.add(trimCatId);

        mockMvc.perform(get("/api/v1/material-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("search", suffix)
                        .param("materialType", "fabric"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(fabricCatId));

        assertAuditActionRecorded(superAdmin, "MaterialCategory", fabricCatId, "CREATE");
        assertAuditActionRecorded(superAdmin, "MaterialCategory", trimCatId, "CREATE");
    }

    @Test
    void colorsAndSizesShouldEnforceHexNormalizationOrderedSortingAndAuditing() throws Exception {
        User superAdmin = createPersistedUser("sa_cs", roleByCode("SUPER_ADMIN"));
        String adminToken = accessTokenFor(superAdmin);
        String suffix = uniqueSuffix();

        // Color with lowercase hexCode -> normalized to uppercase #1E3A5F
        MvcResult colorCreate = mockMvc.perform(post("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "nvy_" + suffix,
                                "name", "Navy Blue " + suffix,
                                "hexCode", "#1e3a5f",
                                "pantoneCode", "19-4024 TCX",
                                "description", "Deep maritime navy"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.code").value("NVY_" + suffix))
                .andExpect(jsonPath("$.hexCode").value("#1E3A5F"))
                .andExpect(jsonPath("$.pantoneCode").value("19-4024 TCX"))
                .andReturn();
        long colorId = extractId(colorCreate);
        createdColorIds.add(colorId);

        // Search by Pantone code
        mockMvc.perform(get("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("search", "19-4024"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(colorId));

        assertAuditActionRecorded(superAdmin, "Color", colorId, "CREATE");

        // Sizes inserted out of alphabetical order: L (40), XS (10), M (30), S (20)
        String group = "GRP_" + suffix;
        long idL = createSize(adminToken, "L_" + suffix, "Large", group, 40);
        long idXS = createSize(adminToken, "XS_" + suffix, "Extra Small", group, 10);
        long idM = createSize(adminToken, "M_" + suffix, "Medium", group, 30);
        long idS = createSize(adminToken, "S_" + suffix, "Small", group, 20);
        createdSizeIds.addAll(List.of(idL, idXS, idM, idS));

        // Default ordering MUST follow sortOrder (XS -> S -> M -> L), NOT alphabetical (L -> M -> S -> XS)
        mockMvc.perform(get("/api/v1/sizes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("sizeGroup", group.toLowerCase()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(4))
                .andExpect(jsonPath("$.content[0].id").value(idXS))
                .andExpect(jsonPath("$.content[1].id").value(idS))
                .andExpect(jsonPath("$.content[2].id").value(idM))
                .andExpect(jsonPath("$.content[3].id").value(idL));

        assertAuditActionRecorded(superAdmin, "Size", idXS, "CREATE");
    }

    private long createSize(String token, String code, String name, String sizeGroup, int sortOrder) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/sizes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", code,
                                "name", name,
                                "sizeGroup", sizeGroup,
                                "sortOrder", sortOrder
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return extractId(result);
    }

    private void assertAuditActionRecorded(User actor, String entityType, long entityId, String action) {
        Page<AuditLog> logs = auditLogRepository.search(
                "MASTER_DATA", action, actor.getUsername(), PageRequest.of(0, 20)
        );
        boolean found = logs.getContent().stream()
                .anyMatch(entry -> entityType.equals(entry.getEntityType())
                        && String.valueOf(entityId).equals(entry.getEntityId()));
        assertThat(found)
                .as("Expected MASTER_DATA/%s/%s audit log for id=%d", entityType, action, entityId)
                .isTrue();
    }

    private long extractId(MvcResult result) throws Exception {
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private String accessTokenFor(User user) {
        return jwtTokenProvider.generateAccessToken(MepmsUserDetailsService.toPrincipal(user));
    }

    private Role roleByCode(String code) {
        return roleRepository.findByCode(code)
                .orElseThrow(() -> new IllegalStateException("Expected seeded role: " + code));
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
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase();
    }
}
