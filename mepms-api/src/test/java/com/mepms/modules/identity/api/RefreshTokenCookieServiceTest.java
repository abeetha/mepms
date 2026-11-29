package com.mepms.modules.identity.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.JwtProperties;
import com.mepms.common.security.JwtTokenProvider;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.BadCredentialsException;

class RefreshTokenCookieServiceTest {

    private static final String TEST_SECRET =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";

    private JwtTokenProvider jwtTokenProvider(long refreshTtlSeconds) {
        return new JwtTokenProvider(new JwtProperties(
                TEST_SECRET,
                "mepms-api",
                null,
                30L,
                900L,
                refreshTtlSeconds
        ));
    }

    @Test
    void createRefreshTokenCookieShouldEnforceSecurityFlagsAndOmitDomainByDefault() {
        AuthCookieProperties props = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "Strict", ""
        );
        RefreshTokenCookieService service = new RefreshTokenCookieService(props, jwtTokenProvider(604800L));

        ResponseCookie cookie = service.createRefreshTokenCookie("opaque-refresh-value");
        String header = cookie.toString();

        assertThat(cookie.getName()).isEqualTo("mepms_refresh_token");
        assertThat(cookie.getValue()).isEqualTo("opaque-refresh-value");
        assertThat(cookie.isHttpOnly()).isTrue();
        assertThat(cookie.isSecure()).isTrue();
        assertThat(cookie.getSameSite()).isEqualTo("Strict");
        assertThat(cookie.getPath()).isEqualTo("/api/v1/auth");
        assertThat(cookie.getMaxAge()).isEqualTo(Duration.ofSeconds(604800L));
        assertThat(cookie.getDomain()).isNull();
        assertThat(header)
                .contains("HttpOnly")
                .contains("Secure")
                .contains("SameSite=Strict")
                .contains("Path=/api/v1/auth")
                .contains("Max-Age=604800")
                .doesNotContain("Domain=");
    }

    @Test
    void clearRefreshTokenCookieShouldMatchCreationAttributesAndZeroMaxAge() {
        AuthCookieProperties props = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "None", "api.example.com"
        );
        RefreshTokenCookieService service = new RefreshTokenCookieService(props, jwtTokenProvider(3600L));

        ResponseCookie created = service.createRefreshTokenCookie("opaque-refresh-value");
        ResponseCookie cleared = service.clearRefreshTokenCookie();

        assertThat(cleared.getName()).isEqualTo(created.getName());
        assertThat(cleared.getValue()).isEmpty();
        assertThat(cleared.isHttpOnly()).isEqualTo(created.isHttpOnly()).isTrue();
        assertThat(cleared.isSecure()).isEqualTo(created.isSecure()).isTrue();
        assertThat(cleared.getSameSite()).isEqualTo(created.getSameSite()).isEqualTo("None");
        assertThat(cleared.getPath()).isEqualTo(created.getPath()).isEqualTo("/api/v1/auth");
        assertThat(cleared.getDomain()).isEqualTo(created.getDomain()).isEqualTo("api.example.com");
        assertThat(cleared.getMaxAge()).isEqualTo(Duration.ZERO);
        assertThat(cleared.toString()).contains("Max-Age=0").contains("Domain=api.example.com");
    }

    @Test
    void extractRefreshTokenShouldReadConfiguredCookieAndRejectDuplicateCookies() {
        AuthCookieProperties props = new AuthCookieProperties(
                "custom_refresh", "/api/v1/auth", false, "Lax", null
        );
        RefreshTokenCookieService service = new RefreshTokenCookieService(props, jwtTokenProvider(3600L));

        MockHttpServletRequest missingRequest = new MockHttpServletRequest();
        assertThat(service.extractRefreshToken(missingRequest)).isEmpty();

        MockHttpServletRequest singleRequest = new MockHttpServletRequest();
        singleRequest.setCookies(
                new Cookie("other_cookie", "ignored"),
                new Cookie("custom_refresh", "token-123")
        );
        assertThat(service.extractRefreshToken(singleRequest)).contains("token-123");

        MockHttpServletRequest duplicateRequest = new MockHttpServletRequest();
        duplicateRequest.setCookies(
                new Cookie("custom_refresh", "token-1"),
                new Cookie("custom_refresh", "token-2")
        );
        assertThatThrownBy(() -> service.extractRefreshToken(duplicateRequest))
                .isInstanceOf(BadCredentialsException.class);
        assertThat(service.extractRefreshTokenLenient(duplicateRequest)).contains("token-1");
    }

    @Test
    void cookiePropertiesShouldRejectInvalidSecurityConfigurations() {
        assertThatThrownBy(() -> new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", false, "None", null
        ))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("secure=true");

        assertThatThrownBy(() -> new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "Invalid", null
        ))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Strict, Lax, or None");

        assertThatThrownBy(() -> new AuthCookieProperties(
                "mepms_refresh_token", "api/v1/auth", true, "Strict", null
        ))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("start with '/'");

        assertThatThrownBy(() -> new AuthCookieProperties(
                "bad;name", "/api/v1/auth", true, "Strict", null
        ))
                .isInstanceOf(IllegalStateException.class);
    }
}
