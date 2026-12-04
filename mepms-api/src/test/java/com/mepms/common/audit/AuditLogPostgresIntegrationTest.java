package com.mepms.common.audit;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.security.JwtTokenProvider;
import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.support.PostgresIntegrationTestSupport;
import com.mepms.support.PostgresIntegrationTestSupport.EnabledIfPostgresAvailable;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@EnabledIfPostgresAvailable
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuditLogPostgresIntegrationTest {

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        PostgresIntegrationTestSupport.configurePostgresProperties(registry);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AuditService auditService;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String testActorUsername;

    @AfterEach
    void cleanUp() {
        if (testActorUsername != null) {
            jdbcTemplate.update("DELETE FROM audit_logs WHERE actor_username = ?", testActorUsername);
            testActorUsername = null;
        }
    }

    @Test
    void listAuditLogsShouldWorkWithAllOptionalFiltersOmittedAndRejectInvalidSort() throws Exception {
        testActorUsername = "audit_it_" + UUID.randomUUID().toString().substring(0, 8);
        auditService.record(
                null,
                testActorUsername,
                "MASTER_DATA",
                "Color",
                "999",
                "CREATE",
                null,
                Map.of("code", "NVY")
        );

        String token = jwtTokenProvider.generateAccessToken(new MepmsUserPrincipal(
                99L,
                testActorUsername,
                testActorUsername + "@mepms.test",
                "Audit Tester",
                "",
                true,
                Set.of("MANAGEMENT_VIEWER"),
                Set.of("AUDIT_READ")
        ));

        // 1. All optional filters omitted (previously caused PSQLException: lower(bytea) does not exist)
        mockMvc.perform(get("/api/v1/audit-logs")
                        .param("page", "0")
                        .param("size", "20")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.content[0].actorUsername").value(testActorUsername))
                .andExpect(jsonPath("$.content[0].module").value("MASTER_DATA"));

        // 2. Module filter supplied while actor filter omitted
        mockMvc.perform(get("/api/v1/audit-logs")
                        .param("module", "MASTER_DATA")
                        .param("page", "0")
                        .param("size", "20")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].actorUsername").value(testActorUsername));

        // 3. LIKE wildcard '%' is escaped rather than matching all rows
        mockMvc.perform(get("/api/v1/audit-logs")
                        .param("actor", "%")
                        .param("page", "0")
                        .param("size", "20")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // 4. Disallowed sort field rejected cleanly with 400 ProblemDetail
        mockMvc.perform(get("/api/v1/audit-logs")
                        .param("page", "0")
                        .param("size", "20")
                        .param("sort", "nonexistentField,asc")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));
    }
}
