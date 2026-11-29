package com.mepms.modules.identity.api.dto;

import com.mepms.modules.identity.domain.Permission;
import com.mepms.modules.identity.domain.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;

public final class RoleDtos {

    private RoleDtos() {
    }

    public record PermissionResponse(
            Long id,
            String code,
            String module,
            String description
    ) {
        public static PermissionResponse from(Permission permission) {
            return new PermissionResponse(
                    permission.getId(),
                    permission.getCode(),
                    permission.getModule(),
                    permission.getDescription()
            );
        }
    }

    public record RoleResponse(
            Long id,
            String code,
            String name,
            String description,
            Set<String> permissions
    ) {
        public static RoleResponse from(Role role) {
            Set<String> codes = role.getPermissions().stream()
                    .map(Permission::getCode)
                    .sorted()
                    .collect(Collectors.collectingAndThen(
                            Collectors.toCollection(LinkedHashSet::new),
                            Collections::unmodifiableSet
                    ));
            return new RoleResponse(
                    role.getId(),
                    role.getCode(),
                    role.getName(),
                    role.getDescription(),
                    codes
            );
        }
    }

    public record CreateRoleRequest(
            @NotBlank(message = "Role code is required")
            @Size(min = 2, max = 60, message = "Role code must be between 2 and 60 characters")
            @Pattern(
                    regexp = "^[A-Za-z][A-Za-z0-9_]*$",
                    message = "Role code must start with a letter and contain only letters, digits, and underscores"
            )
            String code,
            @NotBlank(message = "Role name is required")
            @Size(max = 100, message = "Role name must not exceed 100 characters")
            String name,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description,
            Set<@NotBlank(message = "Permission code must not be blank") String> permissionCodes
    ) {
    }

    public record UpdateRoleRequest(
            @NotBlank(message = "Role name is required")
            @Size(max = 100, message = "Role name must not exceed 100 characters")
            String name,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description,
            @NotNull(message = "Permission codes must be provided")
            Set<@NotBlank(message = "Permission code must not be blank") String> permissionCodes
    ) {
    }
}
