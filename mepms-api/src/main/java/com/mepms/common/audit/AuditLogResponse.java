package com.mepms.common.audit;

import java.time.Instant;

public record AuditLogResponse(
        Long id,
        Long actorId,
        String actorUsername,
        String module,
        String entityType,
        String entityId,
        String action,
        String beforeState,
        String afterState,
        String correlationId,
        Instant occurredAt
) {
    public static AuditLogResponse from(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getActorId(),
                log.getActorUsername(),
                log.getModule(),
                log.getEntityType(),
                log.getEntityId(),
                log.getAction(),
                log.getBeforeState(),
                log.getAfterState(),
                log.getCorrelationId(),
                log.getOccurredAt()
        );
    }
}
