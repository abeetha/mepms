package com.mepms.modules.masterdata.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.InvalidRequestException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.AuthCsrfProperties;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.config.CorsConfig;
import com.mepms.config.SecurityConfig;
import com.mepms.modules.masterdata.api.dto.ColorDtos.ColorResponse;
import com.mepms.modules.masterdata.api.dto.ColorDtos.CreateColorRequest;
import com.mepms.modules.masterdata.api.dto.MaterialCategoryDtos.CreateMaterialCategoryRequest;
import com.mepms.modules.masterdata.api.dto.MaterialCategoryDtos.MaterialCategoryResponse;
import com.mepms.modules.masterdata.api.dto.ProductCategoryDtos.CreateProductCategoryRequest;
import com.mepms.modules.masterdata.api.dto.ProductCategoryDtos.ProductCategoryResponse;
import com.mepms.modules.masterdata.api.dto.SizeDtos.CreateSizeRequest;
import com.mepms.modules.masterdata.api.dto.SizeDtos.SizeResponse;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.CreateUnitOfMeasurementRequest;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.UnitOfMeasurementResponse;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.UpdateUnitOfMeasurementRequest;
import com.mepms.modules.masterdata.application.ColorService;
import com.mepms.modules.masterdata.application.MaterialCategoryService;
import com.mepms.modules.masterdata.application.ProductCategoryService;
import com.mepms.modules.masterdata.application.SizeService;
import com.mepms.modules.masterdata.application.UnitOfMeasurementService;
import com.mepms.modules.masterdata.domain.MaterialType;
import com.mepms.modules.masterdata.domain.UomCategory;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest({
        UnitOfMeasurementController.class,
        ProductCategoryController.class,
        MaterialCategoryController.class,
        ColorController.class,
        SizeController.class
})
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
class ReferenceDataControllerWebMvcTest {

    private static final List<String> BASE_PATHS = List.of(
            "/api/v1/units-of-measurement",
            "/api/v1/product-categories",
            "/api/v1/material-categories",
            "/api/v1/colors",
            "/api/v1/sizes"
    );

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private UnitOfMeasurementService unitOfMeasurementService;

    @MockitoBean
    private ProductCategoryService productCategoryService;

    @MockitoBean
    private MaterialCategoryService materialCategoryService;

    @MockitoBean
    private ColorService colorService;

    @MockitoBean
    private SizeService sizeService;

    private String tokenWithPermissions(Set<String> roles, Set<String> permissions) {
        MepmsUserPrincipal principal = new MepmsUserPrincipal(
                20L,
                "master_admin",
                "master_admin@mepms.test",
                "Master Data Admin",
                "",
                true,
                roles,
                permissions
        );
        return jwtTokenProvider.generateAccessToken(principal);
    }

    @Test
    void unauthenticatedRequestsShouldReturn401ProblemDetailAcrossAllReferenceEndpoints() throws Exception {
        for (String basePath : BASE_PATHS) {
            mockMvc.perform(get(basePath))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(get(basePath + "/1"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(post(basePath)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(put(basePath + "/1")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(patch(basePath + "/1/status")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"active\":false}"))
                    .andExpect(status().isUnauthorized())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }
    }

    @Test
    void missingAuthoritiesShouldReturn403ProblemDetailAcrossAllReferenceEndpoints() throws Exception {
        String noMasterDataToken = tokenWithPermissions(Set.of("USER"), Set.of("ORDER_READ"));
        String readOnlyToken = tokenWithPermissions(Set.of("MERCHANDISER"), Set.of("MASTER_DATA_READ"));

        for (String basePath : BASE_PATHS) {
            mockMvc.perform(get(basePath)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + noMasterDataToken))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"));

            mockMvc.perform(get(basePath + "/1")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + noMasterDataToken))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

            mockMvc.perform(patch(basePath + "/1/status")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"active\":false}"))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        }

        // Verify read-only users also cannot POST or PUT
        mockMvc.perform(post("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"BLK\",\"name\":\"Jet Black\",\"hexCode\":\"#000000\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/v1/sizes/1")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Medium\",\"sizeGroup\":\"ALPHA\",\"sortOrder\":30}"))
                .andExpect(status().isForbidden());

        verify(unitOfMeasurementService, never()).list(any(), any(), any(), any());
        verify(colorService, never()).create(any());
        verify(sizeService, never()).update(any(), any());
    }

    @Test
    void hardDeleteShouldBeRejectedWith405MethodNotAllowedAcrossAllReferenceEndpoints() throws Exception {
        String writeToken = tokenWithPermissions(
                Set.of("SUPER_ADMIN"),
                Set.of("MASTER_DATA_READ", "MASTER_DATA_WRITE")
        );

        for (String basePath : BASE_PATHS) {
            mockMvc.perform(delete(basePath + "/1")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken))
                    .andExpect(status().isMethodNotAllowed())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(405));
        }
    }

    @Test
    void listEndpointsShouldApplyDefaultStableSortingAndPaginationValidation() throws Exception {
        String readToken = tokenWithPermissions(Set.of("PLANNER"), Set.of("MASTER_DATA_READ"));
        Instant now = Instant.parse("2026-11-29T06:00:00Z");

        UnitOfMeasurementResponse uom = new UnitOfMeasurementResponse(
                1L, "MTR", "Meter", "m", UomCategory.LENGTH, 2, "Metric length", true, now, now
        );
        when(unitOfMeasurementService.list(eq("met"), eq("length"), eq(true), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(uom), PageRequest.of(0, 50), 1));

        mockMvc.perform(get("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readToken)
                        .param("search", "met")
                        .param("category", "length")
                        .param("active", "true"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.content[0].code").value("MTR"))
                .andExpect(jsonPath("$.totalElements").value(1));

        ArgumentCaptor<Pageable> uomPageable = ArgumentCaptor.forClass(Pageable.class);
        verify(unitOfMeasurementService).list(eq("met"), eq("length"), eq(true), uomPageable.capture());
        assertThat(uomPageable.getValue().getSort().toList()).containsExactly(
                Sort.Order.asc("category"),
                Sort.Order.asc("code"),
                Sort.Order.asc("id")
        );

        SizeResponse size = new SizeResponse(1L, "M", "Medium", "ALPHA", 30, null, true, now, now);
        when(sizeService.list(eq(null), eq("ALPHA"), eq(true), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(size), PageRequest.of(0, 50), 1));

        mockMvc.perform(get("/api/v1/sizes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readToken)
                        .param("sizeGroup", "ALPHA")
                        .param("active", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].sortOrder").value(30));

        ArgumentCaptor<Pageable> sizePageable = ArgumentCaptor.forClass(Pageable.class);
        verify(sizeService).list(eq(null), eq("ALPHA"), eq(true), sizePageable.capture());
        assertThat(sizePageable.getValue().getSort().toList()).containsExactly(
                Sort.Order.asc("sizeGroup"),
                Sort.Order.asc("sortOrder"),
                Sort.Order.asc("code"),
                Sort.Order.asc("id")
        );

        // Pagination bounds and disallowed sort field -> 400 ProblemDetail
        mockMvc.perform(get("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readToken)
                        .param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));

        mockMvc.perform(get("/api/v1/product-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + readToken)
                        .param("sort", "description,asc"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void createUpdateAndErrorMappingShouldEnforceValidationLocationHeadersAndProblemDetails() throws Exception {
        String writeToken = tokenWithPermissions(
                Set.of("SUPER_ADMIN"),
                Set.of("MASTER_DATA_READ", "MASTER_DATA_WRITE")
        );
        Instant now = Instant.parse("2026-11-29T06:00:00Z");

        // 201 Created + Location header across resources
        when(unitOfMeasurementService.create(any(CreateUnitOfMeasurementRequest.class)))
                .thenReturn(new UnitOfMeasurementResponse(
                        11L, "MTR", "Meter", "m", UomCategory.LENGTH, 2, null, true, now, now
                ));
        mockMvc.perform(post("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "mtr",
                                  "name": "Meter",
                                  "symbol": "m",
                                  "category": "LENGTH",
                                  "decimalPrecision": 2
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/units-of-measurement/11")))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.code").value("MTR"));

        when(productCategoryService.create(any(CreateProductCategoryRequest.class)))
                .thenReturn(new ProductCategoryResponse(12L, "TSHIRT", "T-Shirt", null, true, now, now));
        mockMvc.perform(post("/api/v1/product-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"TSHIRT\",\"name\":\"T-Shirt\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/product-categories/12")));

        when(materialCategoryService.create(any(CreateMaterialCategoryRequest.class)))
                .thenReturn(new MaterialCategoryResponse(
                        13L, "KNIT_FAB", "Knitted Fabric", MaterialType.FABRIC, null, true, now, now
                ));
        mockMvc.perform(post("/api/v1/material-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"KNIT_FAB\",\"name\":\"Knitted Fabric\",\"materialType\":\"FABRIC\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/material-categories/13")));

        when(colorService.create(any(CreateColorRequest.class)))
                .thenReturn(new ColorResponse(14L, "NVY", "Navy Blue", "#1E3A5F", "19-4024 TCX", null, true, now, now));
        mockMvc.perform(post("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"NVY\",\"name\":\"Navy Blue\",\"hexCode\":\"#1e3a5f\",\"pantoneCode\":\"19-4024 TCX\"}"))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/colors/14")));

        when(sizeService.create(any(CreateSizeRequest.class)))
                .thenReturn(new SizeResponse(15L, "XL", "Extra Large", "ALPHA", 50, null, true, now, now));
        mockMvc.perform(post("/api/v1/sizes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"XL\",\"name\":\"Extra Large\",\"sizeGroup\":\"ALPHA\",\"sortOrder\":50}"))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.LOCATION, containsString("/api/v1/sizes/15")));

        // Bean Validation errors -> 400 ProblemDetail with field error map
        mockMvc.perform(post("/api/v1/units-of-measurement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "code": "bad code!",
                                  "name": "",
                                  "symbol": "",
                                  "category": "LENGTH",
                                  "decimalPrecision": 6
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.code").exists())
                .andExpect(jsonPath("$.errors.name").exists())
                .andExpect(jsonPath("$.errors.symbol").exists())
                .andExpect(jsonPath("$.errors.decimalPrecision").exists());

        mockMvc.perform(post("/api/v1/colors")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"RED\",\"name\":\"Red\",\"hexCode\":\"not-hex\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.hexCode").exists());

        mockMvc.perform(post("/api/v1/sizes")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"S\",\"name\":\"Small\",\"sizeGroup\":\"ALPHA\",\"sortOrder\":-1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.sortOrder").exists());

        mockMvc.perform(patch("/api/v1/colors/1/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.active").exists());

        // Service error mappings: 400 InvalidRequest, 404 NotFound, 409 Conflict, 409 OptimisticLock
        when(materialCategoryService.list(any(), eq("INVALID"), any(), any()))
                .thenThrow(new InvalidRequestException("Invalid value for materialType: 'INVALID'"));
        mockMvc.perform(get("/api/v1/material-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .param("materialType", "INVALID"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/invalid-request"));

        when(colorService.getById(999L)).thenThrow(new ResourceNotFoundException("Color", 999L));
        mockMvc.perform(get("/api/v1/colors/999")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/not-found"));

        when(productCategoryService.create(any(CreateProductCategoryRequest.class)))
                .thenThrow(new ConflictException("Product category code already exists: TSHIRT"));
        mockMvc.perform(post("/api/v1/product-categories")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"TSHIRT\",\"name\":\"T-Shirt\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/conflict"));

        when(unitOfMeasurementService.update(eq(11L), any(UpdateUnitOfMeasurementRequest.class)))
                .thenThrow(new OptimisticLockingFailureException("Row was updated or deleted by another transaction"));
        mockMvc.perform(put("/api/v1/units-of-measurement/11")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + writeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Meter",
                                  "symbol": "m",
                                  "category": "LENGTH",
                                  "decimalPrecision": 2
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/conflict"));
    }
}
