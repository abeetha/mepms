package com.mepms.modules.identity.api;

import com.mepms.common.security.AuthCookieProperties;
import com.mepms.common.security.JwtTokenProvider;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class RefreshTokenCookieService {

    private final AuthCookieProperties cookieProperties;
    private final JwtTokenProvider jwtTokenProvider;

    public ResponseCookie createRefreshTokenCookie(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new IllegalArgumentException("Refresh token must not be blank");
        }
        return buildCookie(rawRefreshToken, Duration.ofSeconds(jwtTokenProvider.refreshTokenTtlSeconds()));
    }

    public ResponseCookie clearRefreshTokenCookie() {
        return buildCookie("", Duration.ZERO);
    }

    public Optional<String> extractRefreshToken(HttpServletRequest request) {
        List<String> matchingValues = findMatchingCookieValues(request);
        if (matchingValues.isEmpty()) {
            return Optional.empty();
        }
        if (matchingValues.size() > 1) {
            throw new BadCredentialsException("Multiple refresh token cookies present");
        }
        String value = matchingValues.getFirst();
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        return Optional.of(value.trim());
    }

    public Optional<String> extractRefreshTokenLenient(HttpServletRequest request) {
        List<String> matchingValues = findMatchingCookieValues(request);
        return matchingValues.stream()
                .filter(value -> value != null && !value.isBlank())
                .map(String::trim)
                .findFirst();
    }

    public String cookieName() {
        return cookieProperties.name();
    }

    private List<String> findMatchingCookieValues(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null || cookies.length == 0) {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        String expectedName = cookieProperties.name();
        for (Cookie cookie : cookies) {
            if (cookie != null && expectedName.equals(cookie.getName())) {
                values.add(cookie.getValue());
            }
        }
        return values;
    }

    private ResponseCookie buildCookie(String value, Duration maxAge) {
        ResponseCookie.ResponseCookieBuilder builder = ResponseCookie.from(cookieProperties.name(), value)
                .httpOnly(true)
                .secure(cookieProperties.secure())
                .sameSite(cookieProperties.sameSite())
                .path(cookieProperties.path())
                .maxAge(maxAge);
        if (cookieProperties.domain() != null) {
            builder.domain(cookieProperties.domain());
        }
        return builder.build();
    }
}
