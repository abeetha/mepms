package com.mepms.modules.identity.infrastructure;

import com.mepms.modules.identity.domain.Permission;
import java.util.Collection;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PermissionRepository extends JpaRepository<Permission, Long> {

    List<Permission> findAllByOrderByModuleAscCodeAsc();

    List<Permission> findByCodeIn(Collection<String> codes);

    @Query("""
            SELECT p FROM Permission p
            WHERE (:module IS NULL OR UPPER(p.module) = :module)
              AND (:searchPattern IS NULL
               OR LOWER(p.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(p.module) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(p.description, '')) LIKE :searchPattern ESCAPE '!')
            """)
    Page<Permission> search(
            @Param("module") String module,
            @Param("searchPattern") String searchPattern,
            Pageable pageable
    );
}
