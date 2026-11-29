package com.mepms.common.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Defense-in-depth CSRF and origin protection for cookie-bearing authentication endpoints
 * ({@code POST /api/v1/auth/refresh} and {@code POST /api/v1/auth/logout}).
 *
 * <p>Enforces:
 * <ol>
 *   <li>Strict {@code Origin} / {@code Referer} allowlist verification against configured CORS origins
 *       and the request's own target origin (rejecting missing or {@code null} origins).</li>
 *   <li>Fetch Metadata ({@code Sec-Fetch-Mode} and {@code Sec-Fetch-Site}) validation when supplied by browsers.</li>
 *   <li>A required non-CORS-safelisted custom header (default {@code X-Requested-With: XMLHttpRequest})
 *       that browsers cannot forge via HTML forms or {@code no-cors} requests.</li>
 * </ol>
 */
@Slf4j
public class AuthCookieCsrfFilter extends OncePerRequestFilter {

    private static final Set<String> PROTECTED_PATHS = Set.of(
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout"
    );
    private static final Set<String> ALLOWED_FETCH_MODES = Set.of("cors", "same-origin");
    private static final String CSRF_REJECTION_DETAIL =
            "Request rejected by CSRF and origin protection policy.";

    private final Set<String> normalizedAllowedOrigins;
    private final AuthCookieProperties authCookieProperties;
    private final AuthCsrfProperties authCsrfProperties;
    private final SecurityProblemSupport problemSupport;

    public AuthCookieCsrfFilter(
            Collection<String> allowedOrigins,
            AuthCookieProperties authCookieProperties,
            AuthCsrfProperties authCsrfProperties,
            SecurityProblemSupport problemSupport
    ) {
        this.normalizedAllowedOrigins = allowedOrigins == null
                ? Set.of()
                : allowedOrigins.stream()
                        .map(AuthCookieCsrfFilter::normalizeStrictOrigin)
                        .filter(origin -> origin != null && !origin.isBlank())
                        .collect(Collectors.toUnmodifiableSet());
        this.authCookieProperties = authCookieProperties;
        this.authCsrfProperties = authCsrfProperties;
        this.problemSupport = problemSupport;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!HttpMethod.POST.matches(request.getMethod())) {
            return true;
        }
        String path = resolveApplicationPath(request);
        return !PROTECTED_PATHS.contains(path);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!isValidFetchMetadata(request)) {
            reject(request, response, "Rejected cookie-authenticated request due to Fetch Metadata policy");
            return;
        }

        if (!isTrustedSourceOrigin(request)) {
            reject(request, response, "Rejected cookie-authenticated request due to missing or untrusted Origin/Referer");
            return;
        }

        String csrfHeaderValue = request.getHeader(authCsrfProperties.headerName());
        if (csrfHeaderValue == null || !authCsrfProperties.headerValue().equals(csrfHeaderValue.trim())) {
            reject(request, response, "Rejected cookie-authenticated request due to missing or invalid CSRF header");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private boolean isValidFetchMetadata(HttpServletRequest request) {
        String fetchMode = request.getHeader("Sec-Fetch-Mode");
        if (fetchMode != null && !fetchMode.isBlank()) {
            String normalizedMode = fetchMode.trim().toLowerCase(Locale.ROOT);
            if (!ALLOWED_FETCH_MODES.contains(normalizedMode)) {
                return false;
            }
        }

        String fetchSite = request.getHeader("Sec-Fetch-Site");
        if (fetchSite != null && !fetchSite.isBlank()) {
            String normalizedSite = fetchSite.trim().toLowerCase(Locale.ROOT);
            if ("same-origin".equals(normalizedSite) || "same-site".equals(normalizedSite)) {
                return true;
            }
            if ("cross-site".equals(normalizedSite)) {
                // Cross-site cookie requests are only permissible when SameSite=None is explicitly configured
                // AND the explicit Origin header matches the configured CORS allowlist.
                if (!authCookieProperties.isSameSiteNone()) {
                    return false;
                }
                String origin = normalizeStrictOrigin(request.getHeader(HttpHeaders.ORIGIN));
                return origin != null && normalizedAllowedOrigins.contains(origin);
            }
            return false;
        }
        return true;
    }

    private boolean isTrustedSourceOrigin(HttpServletRequest request) {
        String targetOrigin = buildTargetOrigin(request);
        String originHeader = request.getHeader(HttpHeaders.ORIGIN);
        if (originHeader != null) {
            String normalizedOrigin = normalizeStrictOrigin(originHeader);
            return normalizedOrigin != null && isAllowedOrigin(normalizedOrigin, targetOrigin);
        }

        String refererHeader = request.getHeader(HttpHeaders.REFERER);
        if (refererHeader != null) {
            String refererOrigin = extractOriginFromReferer(refererHeader);
            return refererOrigin != null && isAllowedOrigin(refererOrigin, targetOrigin);
        }

        return false;
    }

    private boolean isAllowedOrigin(String sourceOrigin, String targetOrigin) {
        return normalizedAllowedOrigins.contains(sourceOrigin)
                || (targetOrigin != null && targetOrigin.equals(sourceOrigin));
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, String reason) throws IOException {
        log.warn("{} on path={}", reason, resolveApplicationPath(request));
        problemSupport.writeProblem(
                request,
                response,
                HttpStatus.FORBIDDEN,
                "Access Denied",
                CSRF_REJECTION_DETAIL,
                "access-denied"
        );
    }

    private static String resolveApplicationPath(HttpServletRequest request) {
        String requestUri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && requestUri.startsWith(contextPath)) {
            return requestUri.substring(contextPath.length());
        }
        return requestUri;
    }

    private static String buildTargetOrigin(HttpServletRequest request) {
        String scheme = request.getScheme();
        String host = request.getServerName();
        if (scheme == null || scheme.isBlank() || host == null || host.isBlank()) {
            return null;
        }
        String normalizedScheme = scheme.toLowerCase(Locale.ROOT);
        String normalizedHost = host.toLowerCase(Locale.ROOT);
        int port = request.getServerPort();
        if (port <= 0 || isDefaultPort(normalizedScheme, port)) {
            return normalizedScheme + "://" + normalizedHost;
        }
        return normalizedScheme + "://" + normalizedHost + ":" + port;
    }

    static String normalizeStrictOrigin(String rawOrigin) {
        return parseOrigin(rawOrigin, true);
    }

    static String extractOriginFromReferer(String rawReferer) {
        return parseOrigin(rawReferer, false);
    }

    private static String parseOrigin(String rawUri, boolean strictOrigin) {
        if (rawUri == null) {
            return null;
        }
        String trimmed = rawUri.trim();
        if (trimmed.isEmpty() || "null".equalsIgnoreCase(trimmed) || "*".equals(trimmed)) {
            return null;
        }
        try {
            URI uri = URI.create(trimmed);
            if (uri.getRawUserInfo() != null) {
                return null;
            }
            if (strictOrigin) {
                String path = uri.getRawPath();
                if ((path != null && !path.isEmpty()) || uri.getRawQuery() != null || uri.getRawFragment() != null) {
                    return null;
                }
            }
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) {
                return null;
            }
            String normalizedScheme = scheme.toLowerCase(Locale.ROOT);
            if (!"http".equals(normalizedScheme) && !"https".equals(normalizedScheme)) {
                return null;
            }
            String normalizedHost = host.toLowerCase(Locale.ROOT);
            int port = uri.getPort();
            if (port == -1 || isDefaultPort(normalizedScheme, port)) {
                return normalizedScheme + "://" + normalizedHost;
            }
            return normalizedScheme + "://" + normalizedHost + ":" + port;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static boolean isDefaultPort(String scheme, int port) {
        return ("http".equals(scheme) && port == 80) || ("https".equals(scheme) && port == 443);
    }
}
