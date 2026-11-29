package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.exception.BusinessRuleException;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ForbiddenOperationException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.AuthCsrfProperties;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.config.CorsConfig;
import com.mepms.config.SecurityConfig;
import com.mepms.modules.identity.api.dto.UserDtos.CreateUserRequest;
import com.mepms.modules.identity.api.dto.UserDtos.UpdateUserRequest;
import com.mepms.modules.identity.api.dto.UserDtos.UserResponse;
import com.mepms.modules.identity.application.UserService;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(UserController.class)
@EnableConfigurationProperties({JwtProperties.class, AuthCookieProperties.class, AuthCsrfProperties.class})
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
        "app.jwt.refresh-token-ttl-seconds=604800",
        "app.auth.refresh-cookie.name=mepms_refresh_token",
        "app.auth.refresh-cookie.path=/api/v1/auth",
        "app.auth.refresh-cookie.secure=true",
        "app.auth.refresh-cookie.same-site=Strict",
        "app.auth.refresh-cookie.domain=",
        "app.auth.csrf.header-name=X-Requested-With",
        "app.auth.csrf.header-value=XMLHttpRequest"
})
class UserControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private UserService userService;

    private String tokenWithPermissions(Set<String> roles, Set<String> permissions) {
        MepmsUserPrincipal principal = new MepmsUserPrincipal(
                10L,
                "admin01",
                "admin01@mepms.test",
                "Admin User",
                "",
                true,
                roles,
                permissions
        );
        return jwtTokenProvider.generateAccessToken(principal);
    }

    private UserResponse sampleUserResponse(Long id, boolean active) {
        Instant now = Instant.parse("2026-11-29T04:00:00Z");
        return new UserResponse(
                id,
                "planner01",
                "planner01@mepms.test",
                "Production Planner",
                active,
                Set.of("PLANNER"),
                now,
                now
        );
    }

    @Test
    void unauthenticatedRequestsShouldReturn401ProblemDetailOnAllUserEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/users"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.status").value(401));

        mockMvc.perform(get("/api/v1/users/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(put("/api/v1/users/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(patch("/api/v1/users/1/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":false}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void missingAuthoritiesShouldReturn403ProblemDetailOnEveryUserEndpoint() throws Exception {
        String noUserPermsToken = tokenWithPermissions(Set.of("MERCHANDISER"), Set.of("ORDER_READ"));
        String readOnlyToken = tokenWithPermissions(Set.of("VIEWER"), Set.of("USER_READ"));

        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + noUserPermsToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"))
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(get("/api/v1/users/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + noUserPermsToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "newuser01",
                                  "email": "newuser01@mepms.test",
                                  "password": "StrongPass#2026",
                                  "fullName": "New User",
                                  "roleCodes": ["PLANNER"]
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(put("/api/v1/users/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "updated@mepms.test",
                                  "fullName": "Updated User",
                                  "roleCodes": ["PLANNER"]
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(patch("/api/v1/users/1/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        verify(userService, never()).list(any(), any(), any());
        verify(userService, never()).getById(any());
        verify(userService, never()).create(any());
        verify(userService, never()).update(any(), any());
        verify(userService, never()).updateStatus(any(), eq(false));
    }

    @Test
    void listUsersShouldReturnPageResponseWithStableTieBreakerSortAndNoStoreHeader() throws Exception {
        String token = tokenWithPermissions(Set.of("USER_VIEWER"), Set.of("USER_READ"));
        UserResponse user = sampleUserResponse(5L, true);
        Pageable expectedPageable = PageRequest.of(
                1,
                15,
                Sort.by(Sort.Order.asc("username"), Sort.Order.asc("id"))
        );

        when(userService.list(eq("plan"), eq(true), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(user), expectedPageable, 16));

        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", "plan")
                        .param("active", "true")
                        .param("page", "1")
                        .param("size", "15")
                        .param("sort", "username,asc"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.content[0].id").value(5))
                .andExpect(jsonPath("$.content[0].username").value("planner01"))
                .andExpect(jsonPath("$.content[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.content[0].refreshTokens").doesNotExist())
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(15))
                .andExpect(jsonPath("$.totalElements").value(16))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.first").value(false))
                .andExpect(jsonPath("$.last").value(true));

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(userService).list(eq("plan"), eq(true), pageableCaptor.capture());
        Pageable captured = pageableCaptor.getValue();
        assertThat(captured.getPageNumber()).isEqualTo(1);
        assertThat(captured.getPageSize()).isEqualTo(15);
        assertThat(captured.getSort().toList()).containsExactly(
                Sort.Order.asc("username"),
                Sort.Order.asc("id")
        );
    }

    @Test
    void listUsersShouldRejectInvalidPaginationSortAndQueryTypesWith400ProblemDetail() throws Exception {
        String token = tokenWithPermissions(Set.of("SUPER_ADMIN"), Set.of("USER_READ"));

        // Negative page
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/invalid-request"))
                .andExpect(jsonPath("$.status").value(400));

        // Zero size
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));

        // Exceeds max page size (100)
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.detail").value("Page size must be between 1 and 100."));

        // Disallowed sort property (e.g. passwordHash)
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("sort", "passwordHash,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));

        // Invalid boolean query param
        mockMvc.perform(get("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("active", "notabool"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));

        // Invalid path variable type
        mockMvc.perform(get("/api/v1/users/not-a-number")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(400));

        verify(userService, never()).list(any(), any(), any());
        verify(userService, never()).getById(any());
    }

    @Test
    void createUpdateAndStatusEndpointsShouldReturnProperStatusCodesAndHandleValidationAndErrors() throws Exception {
        String writeToken = tokenWithPermissions(Set.of("SUPER_ADMIN"), Set.of("USER_READ", "USER_WRITE"));
        UserResponse created = sampleUserResponse(99L, true);
        when(userService.create(any(CreateUserRequest.class))).thenReturn(created);

        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "planner01",
                                  "email": "planner01@mepms.test",
                                  "password": "StrongPass#2026",
                                  "fullName": "Production Planner",
                                  "roleCodes": ["PLANNER"]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/users/99")))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.id").value(99))
                .andExpect(jsonPath("$.username").value("planner01"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // Validation error on create
        mockMvc.perform(post("/api/v1/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "a",
                                  "email": "not-an-email",
                                  "password": "short",
                                  "fullName": "",
                                  "roleCodes": []
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/validation-error"))
                .andExpect(jsonPath("$.errors.username").exists())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.password").exists())
                .andExpect(jsonPath("$.errors.fullName").exists())
                .andExpect(jsonPath("$.errors.roleCodes").exists());

        // Empty body on PATCH status MUST fail 400 (never silently deactivate!)
        mockMvc.perform(patch("/api/v1/users/99/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.active").exists());

        // 404 Not Found
        when(userService.getById(404L)).thenThrow(new ResourceNotFoundException("User", 404L));
        mockMvc.perform(get("/api/v1/users/404")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/not-found"))
                .andExpect(jsonPath("$.status").value(404));

        // 409 Conflict
        when(userService.update(eq(99L), any(UpdateUserRequest.class)))
                .thenThrow(new ConflictException("Email already exists: taken@mepms.test"));
        mockMvc.perform(put("/api/v1/users/99")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "taken@mepms.test",
                                  "fullName": "Production Planner",
                                  "roleCodes": ["PLANNER"]
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/conflict"))
                .andExpect(jsonPath("$.status").value(409));

        // 422 Business Rule (e.g. self-deactivation)
        when(userService.updateStatus(10L, false))
                .thenThrow(new BusinessRuleException("Administrators cannot deactivate their own account."));
        mockMvc.perform(patch("/api/v1/users/10/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/business-rule"))
                .andExpect(jsonPath("$.status").value(422));

        // 403 ForbiddenOperationException (privilege escalation)
        when(userService.updateStatus(1L, false))
                .thenThrow(new ForbiddenOperationException("Only SUPER_ADMIN may change the status of an administrative user account."));
        mockMvc.perform(patch("/api/v1/users/1/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"active": false}
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"))
                .andExpect(jsonPath("$.status").value(403));

        verify(userService, never()).list(isNull(), isNull(), any());
    }
}
