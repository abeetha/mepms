package com.mepms.modules.masterdata.infrastructure;

import com.mepms.modules.masterdata.domain.MaterialCategory;
import com.mepms.modules.masterdata.domain.MaterialType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MaterialCategoryRepository extends JpaRepository<MaterialCategory, Long> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    @Query("""
            SELECT m FROM MaterialCategory m
            WHERE (:searchPattern IS NULL
               OR LOWER(m.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(m.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(m.description, '')) LIKE :searchPattern ESCAPE '!')
              AND (:materialType IS NULL OR m.materialType = :materialType)
              AND (:active IS NULL OR m.active = :active)
            """)
    Page<MaterialCategory> search(
            @Param("searchPattern") String searchPattern,
            @Param("materialType") MaterialType materialType,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
