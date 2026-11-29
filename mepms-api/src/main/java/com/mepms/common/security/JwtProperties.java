package com.mepms.common.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
        String secret,
        String issuer,
        String audience,
        long clockSkewSeconds,
        long accessTokenTtlSeconds,
        long refreshTokenTtlSeconds
) {

    public String normalizedIssuer() {
        return issuer == null ? null : issuer.trim();
    }

    public String normalizedAudience() {
        return (audience == null || audience.isBlank()) ? null : audience.trim();
    }

    @Override
    public String toString() {
        return "JwtProperties[secret=[REDACTED]"
                + ", issuer=" + issuer
                + ", audience=" + audience
                + ", clockSkewSeconds=" + clockSkewSeconds
                + ", accessTokenTtlSeconds=" + accessTokenTtlSeconds
                + ", refreshTokenTtlSeconds=" + refreshTokenTtlSeconds
                + "]";
    }
}
