package com.mepms.modules.identity.infrastructure;

import com.mepms.modules.identity.domain.User;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByEmailIgnoreCase(String email);

    @Query("""
            SELECT u FROM User u
            WHERE (:searchPattern IS NULL
               OR LOWER(u.username) LIKE :searchPattern ESCAPE '!'
               OR LOWER(u.fullName) LIKE :searchPattern ESCAPE '!'
               OR LOWER(u.email) LIKE :searchPattern ESCAPE '!')
              AND (:active IS NULL OR u.active = :active)
            """)
    Page<User> search(
            @Param("searchPattern") String searchPattern,
            @Param("active") Boolean active,
            Pageable pageable
    );

    @Query("""
            SELECT COUNT(DISTINCT u.id)
            FROM User u
            JOIN u.roles r
            WHERE u.active = true
              AND r.code = :roleCode
            """)
    long countActiveUsersByRoleCode(@Param("roleCode") String roleCode);
}
