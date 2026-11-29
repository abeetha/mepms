package com.mepms.modules.identity.api;

import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.modules.identity.api.dto.AuthDtos.AuthResponse;
import com.mepms.modules.identity.api.dto.AuthDtos.LoginRequest;
import com.mepms.modules.identity.api.dto.AuthDtos.UserProfileResponse;
import com.mepms.modules.identity.application.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.InsufficientAuthenticationException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private static final String NO_STORE = "no-store";

    private final AuthService authService;
    private final RefreshTokenCookieService refreshTokenCookieService;

    @PostMapping(
            value = "/login",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request) {
        AuthService.AuthTokensResult result = authService.login(request);
        ResponseCookie refreshCookie = refreshTokenCookieService.createRefreshTokenCookie(result.rawRefreshToken());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, refreshCookie.toString())
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(result.response());
    }

    @PostMapping(value = "/refresh", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<AuthResponse> refresh(HttpServletRequest request, HttpServletResponse response) {
        Optional<String> rawRefreshToken = refreshTokenCookieService.extractRefreshToken(request);
        try {
            AuthService.AuthTokensResult result = authService.refresh(rawRefreshToken.orElse(null));
            ResponseCookie rotatedCookie = refreshTokenCookieService.createRefreshTokenCookie(result.rawRefreshToken());
            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, rotatedCookie.toString())
                    .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                    .body(result.response());
        } catch (AuthenticationException ex) {
            if (rawRefreshToken.isPresent()) {
                response.addHeader(
                        HttpHeaders.SET_COOKIE,
                        refreshTokenCookieService.clearRefreshTokenCookie().toString()
                );
            }
            throw ex;
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String rawRefreshToken = refreshTokenCookieService.extractRefreshTokenLenient(request).orElse(null);
        authService.logout(rawRefreshToken);
        ResponseCookie clearCookie = refreshTokenCookieService.clearRefreshTokenCookie();
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, clearCookie.toString())
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .build();
    }

    @GetMapping(value = "/me", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<UserProfileResponse> me(@AuthenticationPrincipal MepmsUserPrincipal principal) {
        if (principal == null) {
            throw new InsufficientAuthenticationException("Authentication is required");
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(UserProfileResponse.from(principal));
    }
}
