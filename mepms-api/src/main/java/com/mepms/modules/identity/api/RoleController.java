package com.mepms.modules.identity.api;

import com.mepms.common.api.PageResponse;
import com.mepms.common.api.PaginationSupport;
import com.mepms.modules.identity.api.dto.RoleDtos.CreateRoleRequest;
import com.mepms.modules.identity.api.dto.RoleDtos.PermissionResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.RoleResponse;
import com.mepms.modules.identity.api.dto.RoleDtos.UpdateRoleRequest;
import com.mepms.modules.identity.application.RoleService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class RoleController {

    private static final String NO_STORE = "no-store";
    private static final Set<String> ALLOWED_ROLE_SORT_FIELDS = Set.of(
            "id",
            "code",
            "name",
            "createdAt",
            "updatedAt"
    );
    private static final Sort DEFAULT_ROLE_SORT = Sort.by(
            Sort.Order.asc("code"),
            Sort.Order.asc("id")
    );
    private static final Set<String> ALLOWED_PERMISSION_SORT_FIELDS = Set.of(
            "id",
            "code",
            "module"
    );
    private static final Sort DEFAULT_PERMISSION_SORT = Sort.by(
            Sort.Order.asc("module"),
            Sort.Order.asc("code"),
            Sort.Order.asc("id")
    );

    private final RoleService roleService;

    @GetMapping(value = "/roles", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('ROLE_READ')")
    public ResponseEntity<PageResponse<RoleResponse>> listRoles(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Sort sort
    ) {
        Pageable pageable = PaginationSupport.toPageable(
                page,
                size,
                sort,
                ALLOWED_ROLE_SORT_FIELDS,
                DEFAULT_ROLE_SORT,
                "id"
        );
        PageResponse<RoleResponse> response = PageResponse.from(roleService.listRoles(search, pageable));
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(response);
    }

    @GetMapping(value = "/roles/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('ROLE_READ')")
    public ResponseEntity<RoleResponse> getRoleById(@PathVariable Long id) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(roleService.getRoleById(id));
    }

    @PostMapping(
            value = "/roles",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('ROLE_WRITE')")
    public ResponseEntity<RoleResponse> createRole(@Valid @RequestBody CreateRoleRequest request) {
        RoleResponse created = roleService.createRole(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location)
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(created);
    }

    @PutMapping(
            value = "/roles/{id}",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('ROLE_WRITE')")
    public ResponseEntity<RoleResponse> updateRole(
            @PathVariable Long id,
            @Valid @RequestBody UpdateRoleRequest request
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(roleService.updateRole(id, request));
    }

    @GetMapping(value = "/permissions", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('ROLE_READ')")
    public ResponseEntity<PageResponse<PermissionResponse>> listPermissions(
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            Sort sort
    ) {
        Pageable pageable = PaginationSupport.toPageable(
                page,
                size,
                sort,
                ALLOWED_PERMISSION_SORT_FIELDS,
                DEFAULT_PERMISSION_SORT,
                "id"
        );
        PageResponse<PermissionResponse> response = PageResponse.from(
                roleService.listPermissions(module, search, pageable)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(response);
    }
}
