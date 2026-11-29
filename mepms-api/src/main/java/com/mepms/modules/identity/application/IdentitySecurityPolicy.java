package com.mepms.modules.identity.application;

import com.mepms.common.security.MepmsUserPrincipal;
import com.mepms.modules.identity.domain.Permission;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

public final class IdentitySecurityPolicy {

    public static final String SUPER_ADMIN_ROLE_CODE = "SUPER_ADMIN";
    private static final String ROLE_PREFIX = "ROLE_";
    private static final String SUPER_ADMIN_AUTHORITY = ROLE_PREFIX + SUPER_ADMIN_ROLE_CODE;

    public static final Set<String> CRITICAL_SUPER_ADMIN_PERMISSIONS = Set.of(
            "USER_READ",
            "USER_WRITE",
            "ROLE_READ",
            "ROLE_WRITE",
            "AUDIT_READ"
    );

    public static final Set<String> ELEVATED_ADMIN_PERMISSIONS = Set.of(
            "USER_WRITE",
            "ROLE_WRITE"
    );

    private IdentitySecurityPolicy() {
    }

    public record ActorContext(
            Long userId,
            String username,
            boolean superAdmin,
            Set<String> permissions
    ) {
    }

    public static ActorContext currentActor() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            return new ActorContext(null, null, false, Set.of());
        }

        boolean hasSuperAdminAuthority = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(Objects::nonNull)
                .anyMatch(SUPER_ADMIN_AUTHORITY::equalsIgnoreCase);

        if (authentication.getPrincipal() instanceof MepmsUserPrincipal principal) {
            boolean superAdmin = hasSuperAdminAuthority
                    || principal.roles().stream().anyMatch(IdentitySecurityPolicy::isSuperAdminRoleCode);
            return new ActorContext(
                    principal.id(),
                    principal.username(),
                    superAdmin,
                    principal.permissions()
            );
        }

        Set<String> permissions = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(Objects::nonNull)
                .filter(authority -> !authority.startsWith(ROLE_PREFIX))
                .collect(Collectors.toUnmodifiableSet());

        return new ActorContext(null, authentication.getName(), hasSuperAdminAuthority, permissions);
    }

    public static boolean isSelf(ActorContext actor, User target) {
        if (actor == null || target == null) {
            return false;
        }
        if (actor.userId() != null && target.getId() != null && actor.userId().equals(target.getId())) {
            return true;
        }
        return actor.username() != null
                && target.getUsername() != null
                && actor.username().equalsIgnoreCase(target.getUsername());
    }

    public static boolean isSuperAdminRoleCode(String code) {
        return code != null && SUPER_ADMIN_ROLE_CODE.equalsIgnoreCase(code.trim());
    }

    public static boolean isSuperAdminRole(Role role) {
        return role != null && isSuperAdminRoleCode(role.getCode());
    }

    public static boolean isElevatedRole(Role role) {
        return role != null && (isSuperAdminRole(role) || containsElevatedPermission(role.getPermissions()));
    }

    public static boolean containsElevatedPermission(Collection<Permission> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return false;
        }
        return permissions.stream()
                .map(Permission::getCode)
                .filter(Objects::nonNull)
                .map(code -> code.trim().toUpperCase(Locale.ROOT))
                .anyMatch(ELEVATED_ADMIN_PERMISSIONS::contains);
    }

    public static boolean hasSuperAdminRole(User user) {
        return user != null
                && user.getRoles() != null
                && user.getRoles().stream().anyMatch(IdentitySecurityPolicy::isSuperAdminRole);
    }

    public static boolean hasElevatedRole(User user) {
        return user != null
                && user.getRoles() != null
                && user.getRoles().stream().anyMatch(IdentitySecurityPolicy::isElevatedRole);
    }

    public static List<String> missingCriticalSuperAdminPermissions(Collection<Permission> permissions) {
        Set<String> present = permissions == null
                ? Set.of()
                : permissions.stream()
                        .map(Permission::getCode)
                        .filter(Objects::nonNull)
                        .map(code -> code.trim().toUpperCase(Locale.ROOT))
                        .collect(Collectors.toSet());

        return CRITICAL_SUPER_ADMIN_PERMISSIONS.stream()
                .filter(required -> !present.contains(required))
                .sorted()
                .toList();
    }
}
