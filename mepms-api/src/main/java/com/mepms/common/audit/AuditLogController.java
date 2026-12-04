package com.mepms.common.audit;

import com.mepms.common.api.PageResponse;
import com.mepms.common.api.PaginationSupport;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/audit-logs")
@RequiredArgsConstructor
public class AuditLogController {

    private static final String NO_STORE = "no-store";
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id",
            "occurredAt",
            "actorUsername",
            "module",
            "entityType",
            "action"
    );
    private static final Sort DEFAULT_SORT = Sort.by(
            Sort.Order.desc("occurredAt"),
            Sort.Order.desc("id")
    );

    private final AuditService auditService;

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('AUDIT_READ')")
    public ResponseEntity<PageResponse<AuditLogResponse>> list(
            @RequestParam(required = false) String module,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String actor,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            Sort sort
    ) {
        Pageable pageable = PaginationSupport.toPageable(page, size, sort, ALLOWED_SORT_FIELDS, DEFAULT_SORT, "id");
        PageResponse<AuditLogResponse> response = PageResponse.from(
                auditService.search(module, action, actor, pageable)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(response);
    }
}
