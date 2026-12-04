package com.mepms.common.audit;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.security.MepmsUserPrincipal;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public void record(
            Long actorId,
            String actorUsername,
            String module,
            String entityType,
            String entityId,
            String action,
            Object beforeState,
            Object afterState
    ) {
        String resolvedActor = actorUsername != null ? actorUsername : currentUsername();
        AuditLog entry = AuditLog.builder()
                .actorId(actorId)
                .actorUsername(resolvedActor)
                .module(module)
                .entityType(entityType)
                .entityId(entityId)
                .action(action)
                .beforeState(toJson(beforeState))
                .afterState(toJson(afterState))
                .correlationId(UUID.randomUUID().toString())
                .occurredAt(Instant.now())
                .build();
        auditLogRepository.save(entry);
    }

    @Transactional
    public void record(String module, String entityType, String entityId, String action, Object beforeState, Object afterState) {
        record(currentActorId(), currentUsername(), module, entityType, entityId, action, beforeState, afterState);
    }

    @Transactional(readOnly = true)
    public Page<AuditLogResponse> search(String module, String action, String actor, Pageable pageable) {
        String normalizedModule = PaginationSupport.normalizeExactFilter(
                module,
                PaginationSupport.MAX_MODULE_FILTER_LENGTH,
                "Module"
        );
        String normalizedAction = PaginationSupport.normalizeExactFilter(action, 40, "Action");
        String actorPattern = PaginationSupport.toContainsLikePattern(actor);
        return auditLogRepository.searchFiltered(normalizedModule, normalizedAction, actorPattern, pageable)
                .map(AuditLogResponse::from);
    }

    private Long currentActorId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof MepmsUserPrincipal principal) {
            return principal.id();
        }
        return null;
    }

    private String currentUsername() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getName())) {
            return auth.getName();
        }
        return "system";
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            log.warn("Failed to serialize audit snapshot: {}", ex.getMessage());
            return null;
        }
    }
}
