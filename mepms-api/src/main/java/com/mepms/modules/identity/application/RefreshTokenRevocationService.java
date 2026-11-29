package com.mepms.modules.identity.application;

import com.mepms.common.audit.AuditService;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenRevocationService {

    private final RefreshTokenRepository refreshTokenRepository;
    private final AuditService auditService;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int revokeAllActiveTokensOnReuse(Long userId, String username, Instant revokedAt) {
        int revokedCount = refreshTokenRepository.revokeAllActiveByUserId(userId, revokedAt);
        auditService.record(
                userId,
                username,
                "IDENTITY",
                "RefreshToken",
                String.valueOf(userId),
                "REFRESH_TOKEN_REUSE_DETECTED",
                null,
                Map.of("revokedActiveTokens", revokedCount)
        );
        log.warn("Refresh token reuse detected for userId={}; revoked {} active refresh token(s)", userId, revokedCount);
        return revokedCount;
    }
}
