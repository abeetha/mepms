package com.mepms.common.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.text.ParseException;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class JwtTokenProvider {

    private static final int MIN_HS256_SECRET_BYTES = 32;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final JwtProperties jwtProperties;
    private final Clock clock;
    private final byte[] signingSecret;
    private final String expectedIssuer;
    private final String expectedAudience;

    @Autowired
    public JwtTokenProvider(JwtProperties jwtProperties) {
        this(jwtProperties, Clock.systemUTC());
    }

    JwtTokenProvider(JwtProperties jwtProperties, Clock clock) {
        if (jwtProperties == null) {
            throw new IllegalStateException("app.jwt configuration must be provided");
        }
        if (clock == null) {
            throw new IllegalArgumentException("Clock must not be null");
        }
        this.jwtProperties = jwtProperties;
        this.clock = clock;
        this.signingSecret = validateAndExtractSecret(jwtProperties.secret());
        this.expectedIssuer = validateIssuer(jwtProperties.normalizedIssuer());
        this.expectedAudience = jwtProperties.normalizedAudience();
        validateTimings(jwtProperties);
    }

    public String generateAccessToken(MepmsUserPrincipal principal) {
        try {
            Instant now = clock.instant();
            Instant expiry = now.plusSeconds(jwtProperties.accessTokenTtlSeconds());

            JWTClaimsSet.Builder claimsBuilder = new JWTClaimsSet.Builder()
                    .jwtID(UUID.randomUUID().toString())
                    .issuer(expectedIssuer)
                    .subject(principal.username())
                    .claim("uid", principal.id())
                    .claim("email", principal.email())
                    .claim("fullName", principal.fullName())
                    .claim("roles", List.copyOf(principal.roles()))
                    .claim("permissions", List.copyOf(principal.permissions()))
                    .issueTime(Date.from(now))
                    .notBeforeTime(Date.from(now))
                    .expirationTime(Date.from(expiry));

            if (expectedAudience != null) {
                claimsBuilder.audience(expectedAudience);
            }

            JWSHeader header = new JWSHeader.Builder(JWSAlgorithm.HS256)
                    .type(JOSEObjectType.JWT)
                    .build();
            SignedJWT signedJWT = new SignedJWT(header, claimsBuilder.build());
            signedJWT.sign(new MACSigner(signingSecret));
            return signedJWT.serialize();
        } catch (JOSEException ex) {
            throw new IllegalStateException("Failed to sign JWT access token", ex);
        }
    }

    public ParsedJwt parseAndValidate(String token) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("JWT token is missing or blank");
        }
        try {
            SignedJWT signedJWT = SignedJWT.parse(token);
            validateHeader(signedJWT.getHeader());

            MACVerifier verifier = new MACVerifier(signingSecret);
            if (!signedJWT.verify(verifier)) {
                throw new IllegalArgumentException("Invalid JWT signature");
            }

            JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
            if (claims == null) {
                throw new IllegalArgumentException("JWT claims are missing");
            }

            validateStandardClaims(claims);

            Long uid = claims.getLongClaim("uid");
            if (uid == null) {
                throw new IllegalArgumentException("JWT uid claim is missing");
            }
            String username = claims.getSubject();
            if (username == null || username.isBlank()) {
                throw new IllegalArgumentException("JWT subject claim is missing");
            }

            String email = claims.getStringClaim("email");
            String fullName = claims.getStringClaim("fullName");
            Set<String> roles = extractStringSetClaim(claims, "roles");
            Set<String> permissions = extractStringSetClaim(claims, "permissions");

            return new ParsedJwt(uid, username, email, fullName, roles, permissions);
        } catch (ParseException | JOSEException ex) {
            throw new IllegalArgumentException("Malformed or invalid JWT token", ex);
        }
    }

    public String generateOpaqueRefreshToken() {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String sha256Hex(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hashed = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hashed);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 not available", ex);
        }
    }

    public long accessTokenTtlSeconds() {
        return jwtProperties.accessTokenTtlSeconds();
    }

    public long refreshTokenTtlSeconds() {
        return jwtProperties.refreshTokenTtlSeconds();
    }

    private void validateHeader(JWSHeader header) {
        if (header == null || !JWSAlgorithm.HS256.equals(header.getAlgorithm())) {
            throw new IllegalArgumentException("Unsupported JWT signing algorithm");
        }
        JOSEObjectType type = header.getType();
        if (type != null && !"JWT".equalsIgnoreCase(type.getType())) {
            throw new IllegalArgumentException("Unsupported JWT token type");
        }
    }

    private void validateStandardClaims(JWTClaimsSet claims) {
        Instant now = clock.instant();
        long skew = jwtProperties.clockSkewSeconds();

        String issuer = claims.getIssuer();
        if (issuer == null || !expectedIssuer.equals(issuer)) {
            throw new IllegalArgumentException("Invalid JWT issuer");
        }

        if (expectedAudience != null) {
            List<String> audiences = claims.getAudience();
            if (audiences == null || !audiences.contains(expectedAudience)) {
                throw new IllegalArgumentException("Invalid JWT audience");
            }
        }

        Date expiration = claims.getExpirationTime();
        if (expiration == null || !expiration.toInstant().plusSeconds(skew).isAfter(now)) {
            throw new IllegalArgumentException("JWT token has expired");
        }

        Date notBefore = claims.getNotBeforeTime();
        if (notBefore != null && notBefore.toInstant().minusSeconds(skew).isAfter(now)) {
            throw new IllegalArgumentException("JWT token is not yet valid");
        }

        Date issuedAt = claims.getIssueTime();
        if (issuedAt == null || issuedAt.toInstant().minusSeconds(skew).isAfter(now)) {
            throw new IllegalArgumentException("Invalid JWT issued-at time");
        }
    }

    private static Set<String> extractStringSetClaim(JWTClaimsSet claims, String claimName) throws ParseException {
        List<String> values = claims.getStringListClaim(claimName);
        if (values == null) {
            return Set.of();
        }
        Set<String> sanitized = new LinkedHashSet<>();
        for (String value : values) {
            if (value == null || value.isBlank()) {
                throw new IllegalArgumentException("JWT claim '" + claimName + "' contains an invalid entry");
            }
            sanitized.add(value);
        }
        return Set.copyOf(sanitized);
    }

    private static byte[] validateAndExtractSecret(String secret) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException("app.jwt.secret must be configured");
        }
        byte[] raw = secret.getBytes(StandardCharsets.UTF_8);
        if (raw.length < MIN_HS256_SECRET_BYTES) {
            throw new IllegalStateException("app.jwt.secret must be at least 32 bytes for HS256");
        }
        return raw;
    }

    private static String validateIssuer(String issuer) {
        if (issuer == null || issuer.isBlank()) {
            throw new IllegalStateException("app.jwt.issuer must be configured");
        }
        return issuer;
    }

    private static void validateTimings(JwtProperties properties) {
        if (properties.accessTokenTtlSeconds() <= 0) {
            throw new IllegalStateException("app.jwt.access-token-ttl-seconds must be positive");
        }
        if (properties.refreshTokenTtlSeconds() <= 0) {
            throw new IllegalStateException("app.jwt.refresh-token-ttl-seconds must be positive");
        }
        if (properties.clockSkewSeconds() < 0) {
            throw new IllegalStateException("app.jwt.clock-skew-seconds must not be negative");
        }
    }

    public record ParsedJwt(
            Long userId,
            String username,
            String email,
            String fullName,
            Set<String> roles,
            Set<String> permissions
    ) {
        public MepmsUserPrincipal toPrincipal() {
            return new MepmsUserPrincipal(userId, username, email, fullName, "", true, roles, permissions);
        }
    }
}
