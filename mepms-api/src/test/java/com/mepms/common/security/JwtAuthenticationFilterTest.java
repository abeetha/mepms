package com.mepms.common.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.audit.AuditLogController;
import com.mepms.common.audit.AuditService;
import com.mepms.config.CorsConfig;
import com.mepms.config.SecurityConfig;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AuditLogController.class)
@EnableConfigurationProperties(JwtProperties.class)
@Import({
        SecurityConfig.class,
        CorsConfig.class,
        JwtTokenProvider.class
})
@TestPropertySource(properties = {
        "app.cors.allowed-origins=http://localhost:5173",
        "app.jwt.secret=K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF",
        "app.jwt.issuer=mepms-api",
        "app.jwt.audience=mepms-web",
        "app.jwt.clock-skew-seconds=30",
        "app.jwt.access-token-ttl-seconds=900",
        "app.jwt.refresh-token-ttl-seconds=604800"
})
class JwtAuthenticationFilterTest {

    private static final String TEST_SECRET =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private AuditService auditService;

    @Test
    void protectedEndpointShouldRejectMissingAuthorizationHeader() throws Exception {
        mockMvc.perform(get("/api/v1/audit-logs"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void protectedEndpointShouldAllowValidHs256BearerTokenWithRequiredPermission() throws Exception {
        when(auditService.search(any(), any(), any(), any())).thenReturn(Page.empty());

        String token = jwtTokenProvider.generateAccessToken(new MepmsUserPrincipal(
                10L, "auditor", "auditor@mepms.example", "Auditor", "", true,
                Set.of("MANAGEMENT_VIEWER"), Set.of("AUDIT_READ")
        ));

        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void protectedEndpointShouldReturnForbiddenWhenPermissionMissing() throws Exception {
        String token = jwtTokenProvider.generateAccessToken(new MepmsUserPrincipal(
                11L, "planner", "planner@mepms.example", "Planner", "", true,
                Set.of("PLANNER"), Set.of("ORDER_READ")
        ));

        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void protectedEndpointShouldRejectHs512AndMalformedBearerTokens() throws Exception {
        Instant now = Instant.now();
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .issuer("mepms-api")
                .audience("mepms-web")
                .subject("auditor")
                .claim("uid", 10L)
                .claim("roles", List.of("MANAGEMENT_VIEWER"))
                .claim("permissions", List.of("AUDIT_READ"))
                .issueTime(Date.from(now))
                .notBeforeTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(300)))
                .build();
        SignedJWT hs512Jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.HS512).type(JOSEObjectType.JWT).build(),
                claims
        );
        hs512Jwt.sign(new MACSigner(TEST_SECRET.getBytes(StandardCharsets.UTF_8)));

        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + hs512Jwt.serialize()))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer malformed.token.value"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer "))
                .andExpect(status().isUnauthorized());
    }
}
