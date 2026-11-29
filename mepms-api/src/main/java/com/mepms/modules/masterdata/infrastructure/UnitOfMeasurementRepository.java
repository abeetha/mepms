package com.mepms.modules.masterdata.infrastructure;

import com.mepms.modules.masterdata.domain.UnitOfMeasurement;
import com.mepms.modules.masterdata.domain.UomCategory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UnitOfMeasurementRepository extends JpaRepository<UnitOfMeasurement, Long> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    @Query("""
            SELECT u FROM UnitOfMeasurement u
            WHERE (:searchPattern IS NULL
               OR LOWER(u.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(u.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(u.symbol) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(u.description, '')) LIKE :searchPattern ESCAPE '!')
              AND (:category IS NULL OR u.category = :category)
              AND (:active IS NULL OR u.active = :active)
            """)
    Page<UnitOfMeasurement> search(
            @Param("searchPattern") String searchPattern,
            @Param("category") UomCategory category,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
