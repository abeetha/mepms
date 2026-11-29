package com.mepms.common.api;

import com.mepms.common.exception.InvalidRequestException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

public final class PaginationSupport {

    public static final int DEFAULT_PAGE = 0;
    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int DEFAULT_PERMISSION_PAGE_SIZE = 50;
    public static final int MAX_PAGE_SIZE = 100;
    public static final int MAX_SEARCH_LENGTH = 150;
    public static final int MAX_MODULE_FILTER_LENGTH = 60;

    private PaginationSupport() {
    }

    public static Pageable toPageable(
            int page,
            int size,
            Sort requestedSort,
            Set<String> allowedSortFields,
            Sort defaultSort,
            String tieBreakerField
    ) {
        if (page < 0) {
            throw new InvalidRequestException("Page index must not be negative.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidRequestException("Page size must be between 1 and " + MAX_PAGE_SIZE + ".");
        }

        Sort effectiveSort = resolveSort(requestedSort, allowedSortFields, defaultSort, tieBreakerField);
        return PageRequest.of(page, size, effectiveSort);
    }

    public static String normalizeSearch(String search) {
        if (search == null || search.isBlank()) {
            return null;
        }
        String trimmed = search.trim();
        if (trimmed.length() > MAX_SEARCH_LENGTH) {
            throw new InvalidRequestException("Search query must not exceed " + MAX_SEARCH_LENGTH + " characters.");
        }
        return trimmed;
    }

    public static String toContainsLikePattern(String search) {
        String normalized = normalizeSearch(search);
        if (normalized == null) {
            return null;
        }
        String escaped = normalized.toLowerCase(Locale.ROOT)
                .replace("!", "!!")
                .replace("%", "!%")
                .replace("_", "!_");
        return "%" + escaped + "%";
    }

    public static String normalizeExactFilter(String value, int maxLength, String fieldName) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() > maxLength) {
            throw new InvalidRequestException(fieldName + " filter must not exceed " + maxLength + " characters.");
        }
        return trimmed.toUpperCase(Locale.ROOT);
    }

    private static Sort resolveSort(
            Sort requestedSort,
            Set<String> allowedSortFields,
            Sort defaultSort,
            String tieBreakerField
    ) {
        if (requestedSort == null || requestedSort.isUnsorted()) {
            return ensureTieBreaker(defaultSort, tieBreakerField);
        }

        List<Sort.Order> validatedOrders = new ArrayList<>();
        for (Sort.Order order : requestedSort) {
            String property = order.getProperty();
            if (!allowedSortFields.contains(property)) {
                throw new InvalidRequestException("Unsupported sort parameter: " + property);
            }
            validatedOrders.add(new Sort.Order(order.getDirection(), property));
        }

        return ensureTieBreaker(Sort.by(validatedOrders), tieBreakerField);
    }

    private static Sort ensureTieBreaker(Sort sort, String tieBreakerField) {
        List<Sort.Order> orders = new ArrayList<>();
        boolean hasTieBreaker = false;
        Sort.Direction lastDirection = Sort.Direction.ASC;

        for (Sort.Order order : sort) {
            orders.add(order);
            lastDirection = order.getDirection();
            if (tieBreakerField.equals(order.getProperty())) {
                hasTieBreaker = true;
            }
        }

        if (!hasTieBreaker) {
            orders.add(new Sort.Order(lastDirection, tieBreakerField));
        }
        return Sort.by(orders);
    }
}
