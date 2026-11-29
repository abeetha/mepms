package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.AuthCsrfProperties;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.config.CorsConfig;
import com.mepms.config.SecurityConfig;
import com.mepms.modules.identity.api.dto.AuthDtos.AuthResponse;
import com.mepms.modules.identity.api.dto.AuthDtos.LoginRequest;
import com.mepms.modules.identity.api.dto.AuthDtos.UserProfileResponse;
import com.mepms.modules.identity.application.AuthService;
import jakarta.servlet.http.Cookie;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@WebMvcTest(AuthController.class)
@EnableConfigurationProperties({JwtProperties.class, AuthCookieProperties.class, AuthCsrfProperties.class})
@Import({
        SecurityConfig.class,
        CorsConfig.class,
        JwtTokenProvider.class,
        RefreshTokenCookieService.class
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
class AuthControllerWebMvcTest {

    private static final String TRUSTED_ORIGIN = "http://localhost:5173";
    private static final String UNTRUSTED_ORIGIN = "https://evil.example";
    private static final String CSRF_HEADER = "X-Requested-With";
    private static final String CSRF_VALUE = "XMLHttpRequest";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @MockitoBean
    private AuthService authService;

    private MepmsUserPrincipal samplePrincipal() {
        return new MepmsUserPrincipal(
                42L,
                "planner01",
                "planner01@mepms.example",
                "Production Planner",
                "",
                true,
                Set.of("PLANNER"),
                Set.of("ORDER_READ", "PLANNING_WRITE")
        );
    }

    @Test
    void loginShouldReturnAccessTokenSetSecureRefreshCookieAndHideRawRefreshTokenFromJson() throws Exception {
        MepmsUserPrincipal principal = samplePrincipal();
        String accessToken = jwtTokenProvider.generateAccessToken(principal);
        String rawRefreshToken = "raw-secret-refresh-token-value-never-in-json";

        when(authService.login(new LoginRequest("planner01", "StrongPass#2026")))
                .thenReturn(new AuthService.AuthTokensResult(
                        new AuthResponse(accessToken, 900L, UserProfileResponse.from(principal)),
                        rawRefreshToken
                ));

        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"planner01","password":"StrongPass#2026"}
                                """))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.accessToken").value(accessToken))
                .andExpect(jsonPath("$.expiresInSeconds").value(900))
                .andExpect(jsonPath("$.user.id").value(42))
                .andExpect(jsonPath("$.user.username").value("planner01"))
                .andExpect(jsonPath("$.refreshToken").doesNotExist())
                .andExpect(jsonPath("$.rawRefreshToken").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain(rawRefreshToken);

        String setCookie = result.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie)
                .isNotNull()
                .contains("mepms_refresh_token=" + rawRefreshToken)
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=604800")
                .doesNotContain("Domain=");
    }

    @Test
    void loginShouldRejectBlankFieldsAndMalformedJsonWithRfc7807BadRequest() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"","password":""}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/validation-error"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.username").exists())
                .andExpect(jsonPath("$.errors.password").exists());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/malformed-request"))
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.detail").value("Request body is missing or malformed."));

        verify(authService, never()).login(any());
    }

    @Test
    void loginShouldReturnConsistent401ProblemDetailForInvalidCredentialsAndDisabledUserWithoutLeakingSecrets()
            throws Exception {
        when(authService.login(new LoginRequest("planner01", "WrongPass#999")))
                .thenThrow(new BadCredentialsException("Bad credentials for planner01"));
        when(authService.login(new LoginRequest("disabled01", "StrongPass#2026")))
                .thenThrow(new DisabledException("User disabled01 is inactive"));

        MvcResult badCreds = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"planner01","password":"WrongPass#999"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.timestamp").exists())
                .andReturn();

        MvcResult disabled = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"disabled01","password":"StrongPass#2026"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.timestamp").exists())
                .andReturn();

        assertThat(badCreds.getResponse().getContentAsString())
                .doesNotContain("WrongPass#999")
                .doesNotContain("Bad credentials for planner01");
        assertThat(disabled.getResponse().getContentAsString())
                .doesNotContain("disabled01")
                .doesNotContain("inactive");
    }

    @Test
    void refreshShouldRotateCookieWhenOriginAndCsrfHeaderAreValid() throws Exception {
        MepmsUserPrincipal principal = samplePrincipal();
        String newAccessToken = jwtTokenProvider.generateAccessToken(principal);
        String oldRefresh = "old-refresh-token-secret";
        String newRefresh = "rotated-refresh-token-secret";

        when(authService.refresh(oldRefresh))
                .thenReturn(new AuthService.AuthTokensResult(
                        new AuthResponse(newAccessToken, 900L, UserProfileResponse.from(principal)),
                        newRefresh
                ));

        MvcResult result = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .header("Sec-Fetch-Site", "same-site")
                        .header("Sec-Fetch-Mode", "cors")
                        .cookie(new Cookie("mepms_refresh_token", oldRefresh)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, TRUSTED_ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.accessToken").value(newAccessToken))
                .andExpect(jsonPath("$.user.username").value("planner01"))
                .andReturn();

        assertThat(result.getResponse().getContentAsString())
                .doesNotContain(oldRefresh)
                .doesNotContain(newRefresh);
        assertThat(result.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("mepms_refresh_token=" + newRefresh)
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=604800");
    }

    @Test
    void refreshShouldReturn401ForMissingExpiredOrRevokedCookieAndClearInvalidCookie() throws Exception {
        when(authService.refresh(null)).thenThrow(new BadCredentialsException("Refresh token is missing"));
        when(authService.refresh("expired-cookie")).thenThrow(new BadCredentialsException("Refresh token has expired"));
        when(authService.refresh("revoked-cookie")).thenThrow(new BadCredentialsException("Refresh token has already been revoked"));

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.status").value(401));

        MvcResult expired = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie("mepms_refresh_token", "expired-cookie")))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andReturn();

        assertThat(expired.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("mepms_refresh_token=;")
                .contains("Max-Age=0")
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth");

        MvcResult revoked = mockMvc.perform(post("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(CSRF_HEADER, CSRF_VALUE)
                        .cookie(new Cookie("mepms_refresh_token", "revoked-cookie")))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andReturn();

        assertThat(revoked.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                .contains("Max-Age=0")
                .contains("Path=/api/v1/auth");
        assertThat(revoked.getResponse().getContentAsString()).doesNotContain("revoked-cookie");
    }

    @Test
    void logoutShouldRevokeClearCookieWithMatchingAttributesHandleMissingCookieAndNeverLogToken() throws Exception {
        String sensitiveToken = "top-secret-raw-refresh-token-do-not-log";
        Logger rootLogger = (Logger) LoggerFactory.getLogger("com.mepms");
        ListAppender<ILoggingEvent> logAppender = new ListAppender<>();
        logAppender.start();
        rootLogger.addAppender(logAppender);

        try {
            MvcResult logoutWithCookie = mockMvc.perform(post("/api/v1/auth/logout")
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", sensitiveToken)))
                    .andExpect(status().isNoContent())
                    .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                    .andReturn();

            verify(authService).logout(sensitiveToken);
            assertThat(logoutWithCookie.getResponse().getContentAsString()).isEmpty();
            assertThat(logoutWithCookie.getResponse().getHeader(HttpHeaders.SET_COOKIE))
                    .contains("mepms_refresh_token=;")
                    .contains("HttpOnly")
                    .contains("Secure")
                    .contains("SameSite=Strict")
                    .contains("Path=/api/v1/auth")
                    .contains("Max-Age=0")
                    .doesNotContain("Domain=")
                    .doesNotContain(sensitiveToken);

            mockMvc.perform(post("/api/v1/auth/logout")
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .header(CSRF_HEADER, CSRF_VALUE))
                    .andExpect(status().isNoContent())
                    .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

            verify(authService).logout(null);
            assertThat(logAppender.list)
                    .allSatisfy(event -> assertThat(event.getFormattedMessage()).doesNotContain(sensitiveToken));
        } finally {
            rootLogger.detachAppender(logAppender);
        }
    }

    @Test
    void meShouldReturnAuthenticatedPrincipalIgnoringClientSuppliedUserIdAndRejectUnauthenticated() throws Exception {
        MepmsUserPrincipal principal = samplePrincipal();
        String accessToken = jwtTokenProvider.generateAccessToken(principal);

        mockMvc.perform(get("/api/v1/auth/me")
                        .param("userId", "999999")
                        .header("X-User-Id", "999999")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.username").value("planner01"))
                .andExpect(jsonPath("$.email").value("planner01@mepms.example"))
                .andExpect(jsonPath("$.fullName").value("Production Planner"));

        mockMvc.perform(get("/api/v1/auth/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.type").value("https://mepms.local/errors/unauthorized"))
                .andExpect(jsonPath("$.title").value("Unauthorized"))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.timestamp").exists());

        mockMvc.perform(get("/api/v1/auth/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer invalid.jwt.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void csrfAndOriginProtectionsShouldRejectForgedRefreshAndLogoutRequestsWithConsistent403ProblemDetail()
            throws Exception {
        for (String endpoint : new String[]{"/api/v1/auth/refresh", "/api/v1/auth/logout"}) {
            // Untrusted Origin
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, UNTRUSTED_ORIGIN)
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.type").value("https://mepms.local/errors/access-denied"))
                    .andExpect(jsonPath("$.status").value(403))
                    .andExpect(jsonPath("$.timestamp").exists());

            // Origin: null (sandboxed iframe)
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, "null")
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Spoofed userinfo Origin
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, "http://evil.example@localhost:5173")
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Missing Origin and Referer
            mockMvc.perform(post(endpoint)
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Untrusted Referer without Origin
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.REFERER, "https://evil.example/csrf-page")
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Trusted Origin but missing CSRF header
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Trusted Origin but wrong CSRF header value
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .header(CSRF_HEADER, "wrong-value")
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Disallowed Fetch Metadata mode (HTML form navigation)
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .header("Sec-Fetch-Mode", "navigate")
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));

            // Cross-site Fetch Metadata when SameSite=Strict
            mockMvc.perform(post(endpoint)
                            .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                            .header(CSRF_HEADER, CSRF_VALUE)
                            .header("Sec-Fetch-Site", "cross-site")
                            .header("Sec-Fetch-Mode", "cors")
                            .cookie(new Cookie("mepms_refresh_token", "valid-token")))
                    .andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.status").value(403));
        }

        verify(authService, never()).refresh(any());
        verify(authService, never()).logout(any());
    }

    @Test
    void corsPreflightShouldAllowConfiguredOriginCredentialsAndCsrfHeaderAndAllowSameOriginRequest() throws Exception {
        mockMvc.perform(options("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, TRUSTED_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Content-Type, X-Requested-With"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, TRUSTED_ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, containsString("X-Requested-With")));

        mockMvc.perform(options("/api/v1/auth/refresh")
                        .header(HttpHeaders.ORIGIN, UNTRUSTED_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                .andExpect(jsonPath("$.status").value(403));

        // Same-origin request (MockMvc defaults to http://localhost:80) succeeds with CSRF header
        mockMvc.perform(post("/api/v1/auth/logout")
                        .header(HttpHeaders.ORIGIN, "http://localhost")
                        .header(CSRF_HEADER, CSRF_VALUE))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, not(containsString("Domain="))));
    }
}
