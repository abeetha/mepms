package com.mepms.common.security;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.servlet.FilterChain;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import tools.jackson.databind.ObjectMapper;

class AuthCookieCsrfFilterTest {

    private final SecurityProblemSupport problemSupport = new SecurityProblemSupport(new ObjectMapper());
    private final AuthCsrfProperties csrfProperties = new AuthCsrfProperties("X-Requested-With", "XMLHttpRequest");

    private AuthCookieCsrfFilter createFilter(AuthCookieProperties cookieProperties, List<String> allowedOrigins) {
        return new AuthCookieCsrfFilter(allowedOrigins, cookieProperties, csrfProperties, problemSupport);
    }

    @Test
    void shouldAllowTrustedRefererFallbackWhenOriginHeaderIsAbsent() throws Exception {
        AuthCookieProperties strictProps = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "Strict", null
        );
        AuthCookieCsrfFilter filter = createFilter(strictProps, List.of("https://erp.example.com"));

        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        request.addHeader(HttpHeaders.REFERER, "https://erp.example.com/dashboard?tab=orders");
        request.addHeader("X-Requested-With", "XMLHttpRequest");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean proceeded = new AtomicBoolean(false);
        FilterChain chain = (req, res) -> proceeded.set(true);

        filter.doFilter(request, response, chain);

        assertThat(proceeded).isTrue();
        assertThat(response.getStatus()).isEqualTo(200);
    }

    @Test
    void shouldRejectOriginWithPathComponentOrSecFetchSiteNone() throws Exception {
        AuthCookieProperties strictProps = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "Strict", null
        );
        AuthCookieCsrfFilter filter = createFilter(strictProps, List.of("https://erp.example.com"));

        MockHttpServletRequest pathInOrigin = new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        pathInOrigin.addHeader(HttpHeaders.ORIGIN, "https://erp.example.com/path");
        pathInOrigin.addHeader("X-Requested-With", "XMLHttpRequest");
        MockHttpServletResponse response1 = new MockHttpServletResponse();
        AtomicBoolean proceeded1 = new AtomicBoolean(false);
        filter.doFilter(pathInOrigin, response1, (req, res) -> proceeded1.set(true));

        assertThat(proceeded1).isFalse();
        assertThat(response1.getStatus()).isEqualTo(403);
        assertThat(response1.getContentType()).contains(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

        MockHttpServletRequest fetchSiteNone = new MockHttpServletRequest("POST", "/api/v1/auth/logout");
        fetchSiteNone.addHeader(HttpHeaders.ORIGIN, "https://erp.example.com");
        fetchSiteNone.addHeader("Sec-Fetch-Site", "none");
        fetchSiteNone.addHeader("X-Requested-With", "XMLHttpRequest");
        MockHttpServletResponse response2 = new MockHttpServletResponse();
        AtomicBoolean proceeded2 = new AtomicBoolean(false);
        filter.doFilter(fetchSiteNone, response2, (req, res) -> proceeded2.set(true));

        assertThat(proceeded2).isFalse();
        assertThat(response2.getStatus()).isEqualTo(403);
    }

    @Test
    void shouldAllowCrossSiteFetchOnlyWhenSameSiteNoneAndOriginExplicitlyAllowlisted() throws Exception {
        AuthCookieProperties crossSiteProps = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "None", null
        );
        AuthCookieCsrfFilter filter = createFilter(crossSiteProps, List.of("https://ui.partner.example"));

        MockHttpServletRequest allowedCrossSite = new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        allowedCrossSite.addHeader(HttpHeaders.ORIGIN, "https://ui.partner.example");
        allowedCrossSite.addHeader("Sec-Fetch-Site", "cross-site");
        allowedCrossSite.addHeader("Sec-Fetch-Mode", "cors");
        allowedCrossSite.addHeader("X-Requested-With", "XMLHttpRequest");
        MockHttpServletResponse response1 = new MockHttpServletResponse();
        AtomicBoolean proceeded1 = new AtomicBoolean(false);
        filter.doFilter(allowedCrossSite, response1, (req, res) -> proceeded1.set(true));

        assertThat(proceeded1).isTrue();

        MockHttpServletRequest untrustedCrossSite = new MockHttpServletRequest("POST", "/api/v1/auth/refresh");
        untrustedCrossSite.addHeader(HttpHeaders.ORIGIN, "https://attacker.example");
        untrustedCrossSite.addHeader("Sec-Fetch-Site", "cross-site");
        untrustedCrossSite.addHeader("Sec-Fetch-Mode", "cors");
        untrustedCrossSite.addHeader("X-Requested-With", "XMLHttpRequest");
        MockHttpServletResponse response2 = new MockHttpServletResponse();
        AtomicBoolean proceeded2 = new AtomicBoolean(false);
        filter.doFilter(untrustedCrossSite, response2, (req, res) -> proceeded2.set(true));

        assertThat(proceeded2).isFalse();
        assertThat(response2.getStatus()).isEqualTo(403);
    }

    @Test
    void shouldNotFilterNonCookieOrNonPostEndpoints() throws Exception {
        AuthCookieProperties strictProps = new AuthCookieProperties(
                "mepms_refresh_token", "/api/v1/auth", true, "Strict", null
        );
        AuthCookieCsrfFilter filter = createFilter(strictProps, List.of("http://localhost:5173"));

        MockHttpServletRequest loginReq = new MockHttpServletRequest("POST", "/api/v1/auth/login");
        AtomicBoolean loginProceeded = new AtomicBoolean(false);
        filter.doFilter(loginReq, new MockHttpServletResponse(), (req, res) -> loginProceeded.set(true));
        assertThat(loginProceeded).isTrue();

        MockHttpServletRequest meReq = new MockHttpServletRequest("GET", "/api/v1/auth/me");
        AtomicBoolean meProceeded = new AtomicBoolean(false);
        filter.doFilter(meReq, new MockHttpServletResponse(), (req, res) -> meProceeded.set(true));
        assertThat(meProceeded).isTrue();

        MockHttpServletRequest preflightReq = new MockHttpServletRequest("OPTIONS", "/api/v1/auth/refresh");
        AtomicBoolean preflightProceeded = new AtomicBoolean(false);
        filter.doFilter(preflightReq, new MockHttpServletResponse(), (req, res) -> preflightProceeded.set(true));
        assertThat(preflightProceeded).isTrue();
    }
}
