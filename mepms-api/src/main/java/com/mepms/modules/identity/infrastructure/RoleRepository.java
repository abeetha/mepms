package com.mepms.modules.identity.infrastructure;

import com.mepms.modules.identity.domain.Role;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RoleRepository extends JpaRepository<Role, Long> {

    Optional<Role> findByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r.id FROM Role r WHERE r.code = :code")
    Optional<Long> lockRoleIdByCode(@Param("code") String code);

    boolean existsByCodeIgnoreCase(String code);

    List<Role> findByCodeIn(Collection<String> codes);

    List<Role> findAllByOrderByCodeAsc();

    @Query("""
            SELECT r FROM Role r
            WHERE (:searchPattern IS NULL
               OR LOWER(r.code) LIKE :searchPattern ESCAPE '!'
               OR LOWER(r.name) LIKE :searchPattern ESCAPE '!'
               OR LOWER(COALESCE(r.description, '')) LIKE :searchPattern ESCAPE '!')
            """)
    Page<Role> search(@Param("searchPattern") String searchPattern, Pageable pageable);
}
