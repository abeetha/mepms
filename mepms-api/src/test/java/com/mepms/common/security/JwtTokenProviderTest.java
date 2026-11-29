package com.mepms.common.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.PlainHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.PlainJWT;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class JwtTokenProviderTest {

    // 64-byte secret supports HS256, HS384, and HS512 in Nimbus so algorithm rejection tests truly verify HS256-only enforcement
    private static final String SECRET_64_BYTES =
            "K9mP4vX2nQ8rT5wZ1bF7jL3cH6yD0sA4eU9gM2kN8pR3qW6vY1xC5zB0hJ7tL4dF";
    private static final String OTHER_SECRET_64_BYTES =
            "Z1xC5vB9nM3kL7jH2gF6dS0aP4oI8uY2tR6eW0qA4sD8fG2hJ6kL0zX4cV8bN2mQ1";
    private static final Instant FIXED_NOW = Instant.parse("2026-11-28T12:00:00Z");

    private static final MepmsUserPrincipal SAMPLE_PRINCIPAL = new MepmsUserPrincipal(
            42L,
            "planner01",
            "planner01@mepms.example",
            "Production Planner",
            "",
            true,
            Set.of("PLANNER"),
            Set.of("ORDER_READ", "PLANNING_WRITE")
    );

    private JwtTokenProvider provider(String issuer, String audience, long clockSkewSeconds, Instant now) {
        JwtProperties properties = new JwtProperties(
                SECRET_64_BYTES,
                issuer,
                audience,
                clockSkewSeconds,
                900L,
                604800L
        );
        return new JwtTokenProvider(properties, Clock.fixed(now, ZoneOffset.UTC));
    }

    @Test
    void generatedTokenShouldPassValidationAndPreserveIdentityClaims() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", "mepms-web", 30L, FIXED_NOW);

        String token = tokenProvider.generateAccessToken(SAMPLE_PRINCIPAL);
        SignedJWT signed = SignedJWT.parse(token);

        assertThat(signed.getHeader().getAlgorithm()).isEqualTo(JWSAlgorithm.HS256);
        assertThat(signed.getHeader().getType()).isEqualTo(JOSEObjectType.JWT);
        assertThat(signed.getJWTClaimsSet().getIssuer()).isEqualTo("mepms-api");
        assertThat(signed.getJWTClaimsSet().getAudience()).containsExactly("mepms-web");
        assertThat(signed.getJWTClaimsSet().getJWTID()).isNotBlank();
        assertThat(signed.getJWTClaimsSet().getNotBeforeTime()).isEqualTo(Date.from(FIXED_NOW));
        assertThat(signed.getJWTClaimsSet().getExpirationTime()).isEqualTo(Date.from(FIXED_NOW.plusSeconds(900)));

        JwtTokenProvider.ParsedJwt parsed = tokenProvider.parseAndValidate(token);
        assertThat(parsed.userId()).isEqualTo(42L);
        assertThat(parsed.username()).isEqualTo("planner01");
        assertThat(parsed.email()).isEqualTo("planner01@mepms.example");
        assertThat(parsed.fullName()).isEqualTo("Production Planner");
        assertThat(parsed.roles()).containsExactly("PLANNER");
        assertThat(parsed.permissions()).containsExactlyInAnyOrder("ORDER_READ", "PLANNING_WRITE");
    }

    @Test
    void shouldRejectTokenSignedWithDifferentSecret() {
        JwtTokenProvider issuerProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        JwtTokenProvider verifierProvider = new JwtTokenProvider(
                new JwtProperties(OTHER_SECRET_64_BYTES, "mepms-api", null, 30L, 900L, 604800L),
                Clock.fixed(FIXED_NOW, ZoneOffset.UTC)
        );

        String token = issuerProvider.generateAccessToken(SAMPLE_PRINCIPAL);

        assertThatThrownBy(() -> verifierProvider.parseAndValidate(token))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid JWT signature");
    }

    @Test
    void shouldRejectTokenWithTamperedPayload() {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String token = tokenProvider.generateAccessToken(SAMPLE_PRINCIPAL);
        String[] parts = token.split("\\.");
        // Tamper payload segment
        String tamperedPayload = parts[1].substring(0, parts[1].length() - 2)
                + (parts[1].endsWith("AA") ? "BB" : "AA");
        String tamperedToken = parts[0] + "." + tamperedPayload + "." + parts[2];

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(tamperedToken))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldRejectExpiredTokenBeyondClockSkew() {
        JwtTokenProvider issuerProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String token = issuerProvider.generateAccessToken(SAMPLE_PRINCIPAL);

        // Token expires at +900s; with 30s skew it is rejected at +930s
        JwtTokenProvider laterProvider = provider("mepms-api", null, 30L, FIXED_NOW.plusSeconds(930));

        assertThatThrownBy(() -> laterProvider.parseAndValidate(token))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("expired");
    }

    @Test
    void shouldAcceptTokenWithinClockSkewAndRejectPastSkew() {
        JwtTokenProvider issuerProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String token = issuerProvider.generateAccessToken(SAMPLE_PRINCIPAL);

        JwtTokenProvider withinSkew = provider("mepms-api", null, 30L, FIXED_NOW.plusSeconds(929));
        assertThat(withinSkew.parseAndValidate(token).username()).isEqualTo("planner01");

        JwtTokenProvider zeroSkewAtExpiry = provider("mepms-api", null, 0L, FIXED_NOW.plusSeconds(900));
        assertThatThrownBy(() -> zeroSkewAtExpiry.parseAndValidate(token))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("expired");
    }

    @Test
    void shouldRejectTokenWhoseNotBeforeIsInFuture() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String futureNbfToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder()
                        .notBeforeTime(Date.from(FIXED_NOW.plusSeconds(120)))
                        .build()
        );

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(futureNbfToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("not yet valid");
    }

    @Test
    void shouldRejectTokenWhoseIssuedAtIsInFuture() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String futureIatToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder()
                        .issueTime(Date.from(FIXED_NOW.plusSeconds(120)))
                        .build()
        );

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(futureIatToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("issued-at");
    }

    @Test
    void shouldRejectAlgNonePlainJwt() {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        PlainJWT unsignedJwt = new PlainJWT(new PlainHeader(), baseClaimsBuilder().build());

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(unsignedJwt.serialize()))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldRejectHs384AndHs512TokensEvenWhenSignedWithSameSecret() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        String hs384Token = signCustomJwt(JWSAlgorithm.HS384, baseClaimsBuilder().build());
        String hs512Token = signCustomJwt(JWSAlgorithm.HS512, baseClaimsBuilder().build());

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(hs384Token))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported JWT signing algorithm");

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(hs512Token))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported JWT signing algorithm");
    }

    @Test
    void shouldRejectRs256Token() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        KeyPair keyPair = generator.generateKeyPair();

        SignedJWT rs256Jwt = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.RS256).type(JOSEObjectType.JWT).build(),
                baseClaimsBuilder().build()
        );
        rs256Jwt.sign(new RSASSASigner(keyPair.getPrivate()));

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(rs256Jwt.serialize()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported JWT signing algorithm");
    }

    @Test
    void shouldRejectWrongOrMissingIssuer() throws Exception {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);

        String wrongIssuerToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder().issuer("rogue-issuer").build()
        );
        String missingIssuerToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder().issuer(null).build()
        );

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(wrongIssuerToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid JWT issuer");
        assertThatThrownBy(() -> tokenProvider.parseAndValidate(missingIssuerToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid JWT issuer");
    }

    @Test
    void shouldEnforceAudienceWhenConfiguredAndIgnoreWhenUnset() throws Exception {
        JwtTokenProvider strictAudienceProvider = provider("mepms-api", "mepms-erp-web", 30L, FIXED_NOW);

        String validAudienceToken = strictAudienceProvider.generateAccessToken(SAMPLE_PRINCIPAL);
        assertThat(strictAudienceProvider.parseAndValidate(validAudienceToken).username()).isEqualTo("planner01");

        String wrongAudienceToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder().audience("other-client").build()
        );
        String missingAudienceToken = signCustomJwt(
                JWSAlgorithm.HS256,
                baseClaimsBuilder().build()
        );

        assertThatThrownBy(() -> strictAudienceProvider.parseAndValidate(wrongAudienceToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid JWT audience");
        assertThatThrownBy(() -> strictAudienceProvider.parseAndValidate(missingAudienceToken))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Invalid JWT audience");

        JwtTokenProvider optionalAudienceProvider = provider("mepms-api", "", 30L, FIXED_NOW);
        assertThat(optionalAudienceProvider.parseAndValidate(missingAudienceToken).username()).isEqualTo("planner01");
    }

    @Test
    void shouldSafelyRejectMalformedNullAndBlankTokens() {
        JwtTokenProvider tokenProvider = provider("mepms-api", null, 30L, FIXED_NOW);

        assertThatThrownBy(() -> tokenProvider.parseAndValidate(null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tokenProvider.parseAndValidate("   "))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tokenProvider.parseAndValidate("not.a.valid.jwt"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> tokenProvider.parseAndValidate("eyJhbGciOiJIUzI1NiJ9.not-base64"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldFailFastOnInvalidJwtConfigurationAndRedactSecretInToString() {
        JwtProperties shortSecret = new JwtProperties("too-short", "mepms-api", null, 30L, 900L, 604800L);
        assertThatThrownBy(() -> new JwtTokenProvider(shortSecret))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("at least 32 bytes");

        JwtProperties blankIssuer = new JwtProperties(SECRET_64_BYTES, " ", null, 30L, 900L, 604800L);
        assertThatThrownBy(() -> new JwtTokenProvider(blankIssuer))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("issuer");

        JwtProperties valid = new JwtProperties(SECRET_64_BYTES, "mepms-api", "mepms-web", 30L, 900L, 604800L);
        assertThat(valid.toString()).doesNotContain(SECRET_64_BYTES).contains("[REDACTED]");
    }

    private JWTClaimsSet.Builder baseClaimsBuilder() {
        return new JWTClaimsSet.Builder()
                .issuer("mepms-api")
                .subject("planner01")
                .claim("uid", 42L)
                .claim("email", "planner01@mepms.example")
                .claim("fullName", "Production Planner")
                .claim("roles", List.of("PLANNER"))
                .claim("permissions", List.of("ORDER_READ"))
                .issueTime(Date.from(FIXED_NOW))
                .notBeforeTime(Date.from(FIXED_NOW))
                .expirationTime(Date.from(FIXED_NOW.plusSeconds(900)));
    }

    private String signCustomJwt(JWSAlgorithm algorithm, JWTClaimsSet claims) throws Exception {
        SignedJWT jwt = new SignedJWT(
                new JWSHeader.Builder(algorithm).type(JOSEObjectType.JWT).build(),
                claims
        );
        jwt.sign(new MACSigner(SECRET_64_BYTES.getBytes(StandardCharsets.UTF_8)));
        return jwt.serialize();
    }
}
