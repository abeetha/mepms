package com.mepms.modules.identity.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.BusinessRuleException;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ForbiddenOperationException;
import com.mepms.common.exception.InvalidRequestException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.identity.api.dto.RoleDtos.CreateRoleRequest;
import com.mepms.modules.identity.api.dto.RoleDtos.PermissionResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.RoleResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.UpdateRoleRequest;
import com.mepms.modules.identity.application.IdentitySecurityPolicy.ActorContext;
import com.mepms.modules.identity.domain.Permission;
import com.mepms.modules.identity.domain.Role;
import com.mepms.modules.identity.infrastructure.PermissionRepository;
import com.mepms.modules.identity.infrastructure.RoleRepository;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RoleService {

    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<RoleResponse> listRoles() {
        return roleRepository.findAllByOrderByCodeAsc().stream()
                .map(RoleResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<RoleResponse> listRoles(String search, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        return roleRepository.search(searchPattern, pageable).map(RoleResponse::from);
    }

    @Transactional(readOnly = true)
    public RoleResponse getRoleById(Long id) {
        Role role = roleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role", id));
        return RoleResponse.from(role);
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> listPermissions() {
        return permissionRepository.findAllByOrderByModuleAscCodeAsc().stream()
                .map(PermissionResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public Page<PermissionResponse> listPermissions(String module, String search, Pageable pageable) {
        String normalizedModule = PaginationSupport.normalizeExactFilter(
                module,
                PaginationSupport.MAX_MODULE_FILTER_LENGTH,
                "Module"
        );
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        return permissionRepository.search(normalizedModule, searchPattern, pageable)
                .map(PermissionResponse::from);
    }

    @Transactional
    public RoleResponse createRole(CreateRoleRequest request) {
        String code = request.code().trim().toUpperCase(Locale.ROOT);
        if (roleRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Role code already exists: " + code);
        }

        Set<Permission> permissions = resolvePermissions(request.permissionCodes());
        ActorContext actor = IdentitySecurityPolicy.currentActor();
        if (!actor.superAdmin() && IdentitySecurityPolicy.containsElevatedPermission(permissions)) {
            throw new ForbiddenOperationException(
                    "Only SUPER_ADMIN may grant elevated administrative permissions."
            );
        }

        Role role = Role.builder()
                .code(code)
                .name(request.name().trim())
                .description(normalizeDescription(request.description()))
                .permissions(permissions)
                .build();

        Role saved = roleRepository.saveAndFlush(role);
        RoleResponse response = RoleResponse.from(saved);
        auditService.record("IDENTITY", "Role", String.valueOf(saved.getId()), "CREATE", null, response);
        return response;
    }

    @Transactional
    public RoleResponse updateRole(Long id, UpdateRoleRequest request) {
        Role role = roleRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Role", id));

        ActorContext actor = IdentitySecurityPolicy.currentActor();
        if (IdentitySecurityPolicy.isSuperAdminRole(role) && !actor.superAdmin()) {
            throw new ForbiddenOperationException("Only SUPER_ADMIN may modify the SUPER_ADMIN role.");
        }
        if (!actor.superAdmin() && IdentitySecurityPolicy.isElevatedRole(role)) {
            throw new ForbiddenOperationException("Only SUPER_ADMIN may modify an elevated administrative role.");
        }

        RoleResponse before = RoleResponse.from(role);
        Set<Permission> permissions = resolvePermissions(request.permissionCodes());

        if (!actor.superAdmin() && IdentitySecurityPolicy.containsElevatedPermission(permissions)) {
            throw new ForbiddenOperationException(
                    "Only SUPER_ADMIN may grant elevated administrative permissions."
            );
        }

        if (IdentitySecurityPolicy.isSuperAdminRole(role)) {
            List<String> missingCritical = IdentitySecurityPolicy.missingCriticalSuperAdminPermissions(permissions);
            if (!missingCritical.isEmpty()) {
                throw new BusinessRuleException(
                        "Cannot remove critical administrative permissions from SUPER_ADMIN: "
                                + String.join(", ", missingCritical)
                );
            }
        }

        role.setName(request.name().trim());
        role.setDescription(normalizeDescription(request.description()));
        role.setPermissions(permissions);

        Role saved = roleRepository.saveAndFlush(role);
        RoleResponse after = RoleResponse.from(saved);
        auditService.record("IDENTITY", "Role", String.valueOf(saved.getId()), "UPDATE", before, after);
        return after;
    }

    private Set<Permission> resolvePermissions(Set<String> codes) {
        if (codes == null || codes.isEmpty()) {
            return new HashSet<>();
        }

        Set<String> normalizedCodes = new LinkedHashSet<>();
        for (String code : codes) {
            if (code == null || code.isBlank()) {
                throw new InvalidRequestException("Permission codes must not contain blank values.");
            }
            normalizedCodes.add(code.trim().toUpperCase(Locale.ROOT));
        }

        List<Permission> found = permissionRepository.findByCodeIn(normalizedCodes);
        if (found.size() != normalizedCodes.size()) {
            Set<String> foundCodes = found.stream()
                    .map(Permission::getCode)
                    .collect(Collectors.toSet());
            List<String> missing = normalizedCodes.stream()
                    .filter(code -> !foundCodes.contains(code))
                    .sorted()
                    .toList();
            throw new BusinessRuleException(
                    "One or more specified permission codes do not exist: " + String.join(", ", missing)
            );
        }
        return new HashSet<>(found);
    }

    private String normalizeDescription(String description) {
        return description != null ? description.trim() : null;
    }
}
