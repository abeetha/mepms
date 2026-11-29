package com.mepms.modules.masterdata.infrastructure;

import com.mepms.modules.masterdata.domain.Color;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ColorRepository extends JpaRepository<Color, Long> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    @Query("""
            SELECT c FROM Color c
            WHERE (:searchPattern IS NULL
               OR LOWER(c.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(c.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(c.pantoneCode, '')) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(c.description, '')) LIKE :searchPattern ESCAPE '!')
              AND (:active IS NULL OR c.active = :active)
            """)
    Page<Color> search(
            @Param("searchPattern") String searchPattern,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
