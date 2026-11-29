package com.mepms.common.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.mepms.common.exception.InvalidRequestException;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class PaginationSupportTest {

    private static final Set<String> ALLOWED_FIELDS = Set.of("id", "username", "createdAt");
    private static final Sort DEFAULT_SORT = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));

    @Test
    void toPageableShouldApplyDefaultSortAndAppendStableTieBreaker() {
        Pageable defaultPageable = PaginationSupport.toPageable(0, 20, Sort.unsorted(), ALLOWED_FIELDS, DEFAULT_SORT, "id");
        assertThat(defaultPageable.getPageNumber()).isZero();
        assertThat(defaultPageable.getPageSize()).isEqualTo(20);
        assertThat(defaultPageable.getSort().toList()).containsExactly(
                Sort.Order.desc("createdAt"),
                Sort.Order.desc("id")
        );

        Pageable customPageable = PaginationSupport.toPageable(
                2,
                100,
                Sort.by(Sort.Order.asc("username")),
                ALLOWED_FIELDS,
                DEFAULT_SORT,
                "id"
        );
        assertThat(customPageable.getPageNumber()).isEqualTo(2);
        assertThat(customPageable.getPageSize()).isEqualTo(100);
        assertThat(customPageable.getSort().toList()).containsExactly(
                Sort.Order.asc("username"),
                Sort.Order.asc("id")
        );

        Pageable alreadyHasTieBreaker = PaginationSupport.toPageable(
                0,
                10,
                Sort.by(Sort.Order.desc("id")),
                ALLOWED_FIELDS,
                DEFAULT_SORT,
                "id"
        );
        assertThat(alreadyHasTieBreaker.getSort().toList()).containsExactly(Sort.Order.desc("id"));
    }

    @Test
    void toPageableShouldRejectInvalidPageSizeAndDisallowedSortFields() {
        assertThatThrownBy(() -> PaginationSupport.toPageable(-1, 20, Sort.unsorted(), ALLOWED_FIELDS, DEFAULT_SORT, "id"))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> PaginationSupport.toPageable(0, 0, Sort.unsorted(), ALLOWED_FIELDS, DEFAULT_SORT, "id"))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> PaginationSupport.toPageable(0, 101, Sort.unsorted(), ALLOWED_FIELDS, DEFAULT_SORT, "id"))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> PaginationSupport.toPageable(
                0, 20, Sort.by("passwordHash"), ALLOWED_FIELDS, DEFAULT_SORT, "id"))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("passwordHash");
    }

    @Test
    void searchAndFilterHelpersShouldEscapeLikeWildcardsAndEnforceMaxLengths() {
        assertThat(PaginationSupport.toContainsLikePattern(null)).isNull();
        assertThat(PaginationSupport.toContainsLikePattern("   ")).isNull();
        assertThat(PaginationSupport.toContainsLikePattern("  Admin_50%! ")).isEqualTo("%admin!_50!%!!%");

        String tooLongSearch = "a".repeat(PaginationSupport.MAX_SEARCH_LENGTH + 1);
        assertThatThrownBy(() -> PaginationSupport.toContainsLikePattern(tooLongSearch))
                .isInstanceOf(InvalidRequestException.class);

        assertThat(PaginationSupport.normalizeExactFilter("  identity ", 60, "Module")).isEqualTo("IDENTITY");
        assertThat(PaginationSupport.normalizeExactFilter(" ", 60, "Module")).isNull();
        assertThatThrownBy(() -> PaginationSupport.normalizeExactFilter("x".repeat(61), 60, "Module"))
                .isInstanceOf(InvalidRequestException.class);
    }
}
