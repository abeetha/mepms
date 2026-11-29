package com.mepms.modules.identity.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.BusinessRuleException;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ForbiddenOperationException;
import com.mepms.common.exception.InvalidRequestException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.identity.api.dto.UserDtos.CreateUserRequest;
import com.mepms.modules.identity.api.dto.UserDtos.UpdateUserRequest;
import com.mepms.modules.identity.api.dto.UserDtos.UserResponse;
import com.mepms.modules.identity.application.IdentitySecurityPolicy.ActorContext;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.domain.User;
import com.mepms.modules.identity.infrastructure.RefreshTokenRepository;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import com.mepms.modules.identity.infrastructure.UserRepository;
import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UserService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<UserResponse> list(String search, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        return userRepository.search(searchPattern, active, pageable).map(UserResponse::from);
    }

    @Transactional(readOnly = true)
    public UserResponse getById(Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));
        return UserResponse.from(user);
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ConflictException("Username already exists: " + username);
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("Email already exists: " + email);
        }

        Set<Role> roles = resolveRoles(request.roleCodes());
        ActorContext actor = IdentitySecurityPolicy.currentActor();
        enforceElevatedRoleAssignment(actor, roles);

        User user = User.builder()
                .username(username)
                .email(email)
                .fullName(request.fullName().trim())
                .passwordHash(passwordEncoder.encode(request.password()))
                .active(true)
                .roles(roles)
                .build();

        User saved = userRepository.saveAndFlush(user);
        UserResponse response = UserResponse.from(saved);
        auditService.record("IDENTITY", "User", String.valueOf(saved.getId()), "CREATE", null, response);
        return response;
    }

    @Transactional
    public UserResponse update(Long id, UpdateUserRequest request) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));

        ActorContext actor = IdentitySecurityPolicy.currentActor();
        if (!actor.superAdmin() && IdentitySecurityPolicy.hasElevatedRole(user)) {
            throw new ForbiddenOperationException(
                    "Only SUPER_ADMIN may modify an administrative user account."
            );
        }

        if (request.newPassword() != null && request.newPassword().isBlank()) {
            throw new InvalidRequestException("New password must not be blank.");
        }

        UserResponse before = UserResponse.from(user);
        String newEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (!user.getEmail().equalsIgnoreCase(newEmail) && userRepository.existsByEmailIgnoreCase(newEmail)) {
            throw new ConflictException("Email already exists: " + newEmail);
        }

        Set<Role> requestedRoles = resolveRoles(request.roleCodes());
        enforceElevatedRoleAssignment(actor, requestedRoles);

        boolean currentlySuperAdmin = IdentitySecurityPolicy.hasSuperAdminRole(user);
        boolean willBeSuperAdmin = requestedRoles.stream().anyMatch(IdentitySecurityPolicy::isSuperAdminRole);
        if (user.isActive() && currentlySuperAdmin && !willBeSuperAdmin) {
            enforceLastActiveSuperAdminProtection("Cannot remove SUPER_ADMIN role from the last active SUPER_ADMIN account.");
        }

        user.setEmail(newEmail);
        user.setFullName(request.fullName().trim());
        user.setRoles(requestedRoles);
        boolean passwordChanged = request.newPassword() != null;
        if (passwordChanged) {
            user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        }

        User saved = userRepository.saveAndFlush(user);
        if (passwordChanged) {
            refreshTokenRepository.revokeAllActiveByUserId(saved.getId(), Instant.now());
        }

        UserResponse after = UserResponse.from(saved);
        auditService.record("IDENTITY", "User", String.valueOf(saved.getId()), "UPDATE", before, after);
        return after;
    }

    @Transactional
    public UserResponse updateStatus(Long id, boolean active) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));

        ActorContext actor = IdentitySecurityPolicy.currentActor();
        if (!active && IdentitySecurityPolicy.isSelf(actor, user)) {
            throw new BusinessRuleException("Administrators cannot deactivate their own account.");
        }

        if (!actor.superAdmin() && IdentitySecurityPolicy.hasElevatedRole(user)) {
            throw new ForbiddenOperationException(
                    "Only SUPER_ADMIN may change the status of an administrative user account."
            );
        }

        if (!active && user.isActive() && IdentitySecurityPolicy.hasSuperAdminRole(user)) {
            enforceLastActiveSuperAdminProtection("Cannot deactivate the last active SUPER_ADMIN account.");
        }

        boolean previous = user.isActive();
        user.setActive(active);
        User saved = userRepository.saveAndFlush(user);

        int revokedTokens = 0;
        if (!active) {
            revokedTokens = refreshTokenRepository.revokeAllActiveByUserId(saved.getId(), Instant.now());
        }

        Map<String, Object> afterState = new LinkedHashMap<>();
        afterState.put("active", active);
        if (!active) {
            afterState.put("revokedRefreshTokens", revokedTokens);
        }

        auditService.record(
                "IDENTITY",
                "User",
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                afterState
        );
        return UserResponse.from(saved);
    }

    private void enforceElevatedRoleAssignment(ActorContext actor, Set<Role> roles) {
        if (actor.superAdmin()) {
            return;
        }
        boolean assignsElevatedRole = roles.stream().anyMatch(IdentitySecurityPolicy::isElevatedRole);
        if (assignsElevatedRole) {
            throw new ForbiddenOperationException(
                    "Only SUPER_ADMIN may assign elevated administrative roles."
            );
        }
    }

    private void enforceLastActiveSuperAdminProtection(String message) {
        roleRepository.lockRoleIdByCode(IdentitySecurityPolicy.SUPER_ADMIN_ROLE_CODE);
        long activeSuperAdminCount = userRepository.countActiveUsersByRoleCode(
                IdentitySecurityPolicy.SUPER_ADMIN_ROLE_CODE
        );
        if (activeSuperAdminCount <= 1) {
            throw new BusinessRuleException(message);
        }
    }

    private Set<Role> resolveRoles(Set<String> roleCodes) {
        if (roleCodes == null || roleCodes.isEmpty()) {
            throw new InvalidRequestException("At least one role code must be specified.");
        }

        Set<String> normalizedCodes = new LinkedHashSet<>();
        for (String code : roleCodes) {
            if (code == null || code.isBlank()) {
                throw new InvalidRequestException("Role codes must not contain blank values.");
            }
            normalizedCodes.add(code.trim().toUpperCase(Locale.ROOT));
        }

        List<Role> found = roleRepository.findByCodeIn(normalizedCodes);
        if (found.size() != normalizedCodes.size()) {
            Set<String> foundCodes = found.stream()
                    .map(Role::getCode)
                    .collect(Collectors.toSet());
            List<String> missing = normalizedCodes.stream()
                    .filter(code -> !foundCodes.contains(code))
                    .sorted()
                    .toList();
            throw new BusinessRuleException("One or more specified role codes do not exist: " + String.join(", ", missing));
        }
        return new HashSet<>(found);
    }
}
