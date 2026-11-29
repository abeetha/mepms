package com.mepms.modules.masterdata.infrastructure;

import com.mepms.modules.masterdata.domain.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SizeRepository extends JpaRepository<Size, Long> {

    boolean existsByCodeIgnoreCase(String code);

    @Query("""
            SELECT s FROM Size s
            WHERE (:searchPattern IS NULL
               OR LOWER(s.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(s.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(s.sizeGroup) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(s.description, '')) LIKE :searchPattern ESCAPE '!')
              AND (:sizeGroup IS NULL OR UPPER(s.sizeGroup) = :sizeGroup)
              AND (:active IS NULL OR s.active = :active)
            """)
    Page<Size> search(
            @Param("searchPattern") String searchPattern,
            @Param("sizeGroup") String sizeGroup,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
