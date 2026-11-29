package com.mepms.modules.identity.application;

import com.mepms.common.audit.AuditService;
import com.mepms.common.security.JwtTokenProvider;
import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.modules.identity.api.dto.AuthDtos.AuthResponse;
import com.mepms.modules.identity.api.dto.AuthDtos.LoginRequest;
import com.mepms.modules.identity.api.dto.AuthDtos.UserProfileResponse;
import com.mepms.modules.identity.domain.RefreshToken;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RefreshTokenRevocationService refreshTokenRevocationService;
    private final AuditService auditService;

    public record AuthTokensResult(AuthResponse response, String rawRefreshToken) {
    }

    @Transactional
    public AuthTokensResult login(LoginRequest request) {
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(request.username().trim(), request.password())
        );
        MepmsUserPrincipal principal = (MepmsUserPrincipal) authentication.getPrincipal();
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));

        String rawRefreshToken = issueRefreshToken(user);
        String accessToken = jwtTokenProvider.generateAccessToken(principal);

        auditService.record(
                user.getId(),
                user.getUsername(),
                "IDENTITY",
                "User",
                String.valueOf(user.getId()),
                "LOGIN",
                null,
                Map.of("username", user.getUsername())
        );

        AuthResponse response = new AuthResponse(
                accessToken,
                jwtTokenProvider.accessTokenTtlSeconds(),
                UserProfileResponse.from(principal)
        );
        return new AuthTokensResult(response, rawRefreshToken);
    }

    @Transactional
    public AuthTokensResult refresh(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new BadCredentialsException("Refresh token is missing");
        }
        String hash = jwtTokenProvider.sha256Hex(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHashForUpdate(hash)
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));

        Instant now = Instant.now();
        if (existing.isRevoked()) {
            // Possible token reuse: commit revocation of all active sessions in an independent REQUIRES_NEW transaction
            User user = existing.getUser();
            refreshTokenRevocationService.revokeAllActiveTokensOnReuse(user.getId(), user.getUsername(), now);
            throw new BadCredentialsException("Refresh token has already been revoked");
        }
        if (existing.isExpired(now)) {
            throw new BadCredentialsException("Refresh token has expired");
        }

        User user = existing.getUser();
        if (!user.isActive()) {
            throw new DisabledException("User account is inactive");
        }

        existing.setRevokedAt(now);
        refreshTokenRepository.save(existing);

        String newRawRefresh = issueRefreshToken(user);
        MepmsUserPrincipal principal = MepmsUserDetailsService.toPrincipal(user);
        String newAccessToken = jwtTokenProvider.generateAccessToken(principal);

        AuthResponse response = new AuthResponse(
                newAccessToken,
                jwtTokenProvider.accessTokenTtlSeconds(),
                UserProfileResponse.from(principal)
        );
        return new AuthTokensResult(response, newRawRefresh);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = jwtTokenProvider.sha256Hex(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(hash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.setRevokedAt(Instant.now());
                refreshTokenRepository.save(token);
                User user = token.getUser();
                auditService.record(
                        user.getId(),
                        user.getUsername(),
                        "IDENTITY",
                        "User",
                        String.valueOf(user.getId()),
                        "LOGOUT",
                        null,
                        null
                );
            }
        });
    }

    private String issueRefreshToken(User user) {
        String raw = jwtTokenProvider.generateOpaqueRefreshToken();
        Instant now = Instant.now();
        RefreshToken entity = RefreshToken.builder()
                .user(user)
                .tokenHash(jwtTokenProvider.sha256Hex(raw))
                .createdAt(now)
                .expiresAt(now.plusSeconds(jwtTokenProvider.refreshTokenTtlSeconds()))
                .build();
        refreshTokenRepository.save(entity);
        return raw;
    }
}
