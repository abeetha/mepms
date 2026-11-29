package com.mepms.modules.identity.api.dto;

import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

public final class UserDtos {

    private UserDtos() {
    }

    public record UserResponse(
            Long id,
            String username,
            String email,
            String fullName,
            boolean active,
            Set<String> roles,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static UserResponse from(User user) {
            Set<String> roleCodes = user.getRoles().stream()
                    .map(Role::getCode)
                    .sorted()
                    .collect(Collectors.collectingAndThen(
                            Collectors.toCollection(LinkedHashSet::new),
                            Collections::unmodifiableSet
                    ));
            return new UserResponse(
                    user.getId(),
                    user.getUsername(),
                    user.getEmail(),
                    user.getFullName(),
                    user.isActive(),
                    roleCodes,
                    user.getCreatedAt(),
                    user.getUpdatedAt()
            );
        }
    }

    public record CreateUserRequest(
            @NotBlank(message = "Username is required")
            @Size(min = 3, max = 60, message = "Username must be between 3 and 60 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9._-]+$",
                    message = "Username may only contain letters, digits, dots, underscores, and hyphens"
            )
            String username,
            @NotBlank(message = "Email is required")
            @Email(message = "Email must be a valid email address")
            @Size(max = 150, message = "Email must not exceed 150 characters")
            String email,
            @NotBlank(message = "Password is required")
            @Size(min = 8, max = 100, message = "Password must be between 8 and 100 characters")
            String password,
            @NotBlank(message = "Full name is required")
            @Size(max = 150, message = "Full name must not exceed 150 characters")
            String fullName,
            @NotEmpty(message = "At least one role code is required")
            Set<@NotBlank(message = "Role code must not be blank") String> roleCodes
    ) {
    }

    public record UpdateUserRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Email must be a valid email address")
            @Size(max = 150, message = "Email must not exceed 150 characters")
            String email,
            @NotBlank(message = "Full name is required")
            @Size(max = 150, message = "Full name must not exceed 150 characters")
            String fullName,
            @Size(min = 8, max = 100, message = "New password must be between 8 and 100 characters")
            String newPassword,
            @NotEmpty(message = "At least one role code is required")
            Set<@NotBlank(message = "Role code must not be blank") String> roleCodes
    ) {
    }

    public record UpdateUserStatusRequest(
            @NotNull(message = "Active status is required")
            Boolean active
    ) {
    }
}
