package com.mepms.modules.identity.api.dto;

import com.mepms.common.security.MepmsUserPrincipal;
import jakarta.validation.constraints.NotBlank;
import java.util.Set;

public final class AuthDtos {

    private AuthDtos() {
    }

    public record LoginRequest(
            @NotBlank(message = "Username is required") String username,
            @NotBlank(message = "Password is required") String password
    ) {
    }

    public record UserProfileResponse(
            Long id,
            String username,
            String email,
            String fullName,
            Set<String> roles,
            Set<String> permissions
    ) {
        public static UserProfileResponse from(MepmsUserPrincipal principal) {
            return new UserProfileResponse(
                    principal.id(),
                    principal.username(),
                    principal.email(),
                    principal.fullName(),
                    principal.roles(),
                    principal.permissions()
            );
        }
    }

    public record AuthResponse(
            String accessToken,
            long expiresInSeconds,
            UserProfileResponse user
    ) {
    }
}
