package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
import com.mepms.modules.identity.api.dto.RoleDtos.CreateRoleRequest;
import com.mepms.modules.identity.api.dto.RoleDtos.PermissionResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.RoleResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.UpdateRoleRequest;
import com.mepms.modules.identity.application.RoleService;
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

@WebMvcTest(RoleController.class)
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
class RoleControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private RoleService roleService;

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

    @Test
    void unauthenticatedRequestsShouldReturn401ProblemDetailOnAllRoleAndPermissionEndpoints() throws Exception {
        mockMvc.perform(get("/api/v1/roles"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/roles/1"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/roles")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(put("/api/v1/roles/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/permissions"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void missingAuthoritiesShouldReturn403ProblemDetailOnEveryRoleAndPermissionEndpoint() throws Exception {
        String noRolePermsToken = tokenWithPermissions(Set.of("PLANNER"), Set.of("PLANNING_READ"));
        String roleReadOnlyToken = tokenWithPermissions(Set.of("AUDITOR"), Set.of("ROLE_READ"));

        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + noRolePermsToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"));

        mockMvc.perform(get("/api/v1/roles/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + noRolePermsToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + noRolePermsToken))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + roleReadOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "QA_LEAD",
                                  "name": "QA Lead",
                                  "permissionCodes": ["QC_READ"]
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(put("/api/v1/roles/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + roleReadOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Updated Role",
                                  "permissionCodes": ["QC_READ"]
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        verify(roleService, never()).listRoles(any(), any());
        verify(roleService, never()).listPermissions(any(), any(), any());
        verify(roleService, never()).createRole(any());
        verify(roleService, never()).updateRole(any(), any());
    }

    @Test
    void listRolesAndPermissionsShouldReturnPageResponseWithStableSortingAndModuleFiltering() throws Exception {
        String token = tokenWithPermissions(Set.of("ROLE_VIEWER"), Set.of("ROLE_READ"));

        RoleResponse role = new RoleResponse(1L, "PLANNER", "Production Planner", "Planning role", Set.of("ORDER_READ"));
        when(roleService.listRoles(eq("plan"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(role), PageRequest.of(0, 10), 1));

        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("search", "plan")
                        .param("page", "0")
                        .param("size", "10")
                        .param("sort", "name,desc"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.content[0].code").value("PLANNER"))
                .andExpect(jsonPath("$.content[0].permissions[0]").value("ORDER_READ"))
                .andExpect(jsonPath("$.totalElements").value(1));

        ArgumentCaptor<Pageable> rolePageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(roleService).listRoles(eq("plan"), rolePageableCaptor.capture());
        assertThat(rolePageableCaptor.getValue().getSort().toList()).containsExactly(
                Sort.Order.desc("name"),
                Sort.Order.desc("id")
        );

        PermissionResponse perm = new PermissionResponse(1L, "USER_READ", "IDENTITY", "View users");
        when(roleService.listPermissions(eq("IDENTITY"), eq("user"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(perm), PageRequest.of(0, 50), 1));

        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                        .param("module", "IDENTITY")
                        .param("search", "user"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.content[0].code").value("USER_READ"))
                .andExpect(jsonPath("$.content[0].module").value("IDENTITY"))
                .andExpect(jsonPath("$.totalElements").value(1));

        ArgumentCaptor<Pageable> permPageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(roleService).listPermissions(eq("IDENTITY"), eq("user"), permPageableCaptor.capture());
        assertThat(permPageableCaptor.getValue().getSort().toList()).containsExactly(
                Sort.Order.asc("module"),
                Sort.Order.asc("code"),
                Sort.Order.asc("id")
        );
    }

    @Test
    void creatingArbitraryPermissionViaPostShouldBeRejectedWith405ProblemDetail() throws Exception {
        String superAdminToken = tokenWithPermissions(Set.of("SUPER_ADMIN"), Set.of("ROLE_READ", "ROLE_WRITE"));

        mockMvc.perform(post("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "ARBITRARY_ROOT_EXEC",
                                  "module": "IDENTITY",
                                  "description": "Arbitrary permission"
                                }
                                """))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(405));
    }

    @Test
    void createAndUpdateRolesShouldValidateInputsEnforcePaginationLimitsAndMapServiceErrors() throws Exception {
        String writeToken = tokenWithPermissions(Set.of("SUPER_ADMIN"), Set.of("ROLE_READ", "ROLE_WRITE"));

        // Invalid pagination & sort
        mockMvc.perform(get("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/permissions")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .param("sort", "description,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // Successful create returns 201 + Location
        RoleResponse created = new RoleResponse(15L, "QA_LEAD", "QA Lead", "Quality lead", Set.of("QC_READ"));
        when(roleService.createRole(any(CreateRoleRequest.class))).thenReturn(created);

        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "QA_LEAD",
                                  "name": "QA Lead",
                                  "description": "Quality lead",
                                  "permissionCodes": ["QC_READ"]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/roles/15")))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.id").value(15))
                .andExpect(jsonPath("$.code").value("QA_LEAD"));

        // Invalid role code pattern & missing required fields -> 400
        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "123 invalid!",
                                  "name": ""
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.code").exists())
                .andExpect(jsonPath("$.errors.name").exists());

        // Update missing permissionCodes -> 400
        mockMvc.perform(put("/api/v1/roles/15")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "QA Lead"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.errors.permissionCodes").exists());

        // 404 Not Found
        when(roleService.getRoleById(999L)).thenThrow(new ResourceNotFoundException("Role", 999L));
        mockMvc.perform(get("/api/v1/roles/999")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        // 409 Conflict
        when(roleService.createRole(any(CreateRoleRequest.class)))
                .thenThrow(new ConflictException("Role code already exists: PLANNER"));
        mockMvc.perform(post("/api/v1/roles")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "PLANNER",
                                  "name": "Duplicate Planner",
                                  "permissionCodes": ["PLANNING_READ"]
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(409));

        // 422 BusinessRuleException (e.g. removing critical SUPER_ADMIN permissions)
        when(roleService.updateRole(eq(1L), any(UpdateRoleRequest.class)))
                .thenThrow(new BusinessRuleException("Cannot remove critical administrative permissions from SUPER_ADMIN: ROLE_WRITE"));
        mockMvc.perform(put("/api/v1/roles/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Super Admin",
                                  "permissionCodes": ["USER_READ"]
                                }
                                """))
                .andExpect(status().is(422))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(422));

        // 403 ForbiddenOperationException (non-SUPER_ADMIN modifying elevated role)
        when(roleService.updateRole(eq(2L), any(UpdateRoleRequest.class)))
                .thenThrow(new ForbiddenOperationException("Only SUPER_ADMIN may grant elevated administrative permissions."));
        mockMvc.perform(put("/api/v1/roles/2")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Custom Role",
                                  "permissionCodes": ["ROLE_WRITE"]
                                }
                                """))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(403));
    }
}
