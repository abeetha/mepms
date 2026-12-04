package com.mepms.common.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    @Query("""
            SELECT a FROM AuditLog a
            WHERE (:module IS NULL OR a.module = :module)
              AND (:action IS NULL OR a.action = :action)
              AND (:actor IS NULL OR LOWER(a.actorUsername) LIKE CONCAT('%', LOWER(CAST(:actor AS string)), '%'))
            ORDER BY a.occurredAt DESC, a.id DESC
            """)
    Page<AuditLog> search(
            @Param("module") String module,
            @Param("action") String action,
            @Param("actor") String actor,
            Pageable pageable
    );

    @Query("""
            SELECT a FROM AuditLog a
            WHERE (:module IS NULL OR a.module = :module)
              AND (:action IS NULL OR a.action = :action)
              AND (:actorPattern IS NULL OR LOWER(a.actorUsername) LIKE :actorPattern ESCAPE '!')
            """)
    Page<AuditLog> searchFiltered(
            @Param("module") String module,
            @Param("action") String action,
            @Param("actorPattern") String actorPattern,
            Pageable pageable
    );
}
