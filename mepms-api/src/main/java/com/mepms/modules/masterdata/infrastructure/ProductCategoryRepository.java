package com.mepms.modules.masterdata.infrastructure;

import com.mepms.modules.masterdata.domain.ProductCategory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductCategoryRepository extends JpaRepository<ProductCategory, Long> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    @Query("""
            SELECT p FROM ProductCategory p
            WHERE (:searchPattern IS NULL
               OR LOWER(p.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(p.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(p.description, '')) LIKE :searchPattern ESCAPE '!')
              AND (:active IS NULL OR p.active = :active)
            """)
    Page<ProductCategory> search(
            @Param("searchPattern") String searchPattern,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
