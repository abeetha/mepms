package com.mepms.modules.masterdata.application;

import com.mepms.common.exception.InvalidRequestException;
import java.util.Arrays;
import java.util.Locale;
import java.util.stream.Collectors;

final class MasterDataSupport {

    static final String AUDIT_MODULE_MASTER_DATA = "MASTER_DATA";

    private MasterDataSupport() {
    }

    static String normalizeCode(String value) {
        return value.trim().toUpperCase(Locale.ROOT);
    }

    static String normalizeRequiredText(String value) {
        return value.trim();
    }

    static String normalizeOptionalText(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    static String normalizeOptionalUpper(String value) {
        String normalized = normalizeOptionalText(value);
        return normalized != null ? normalized.toUpperCase(Locale.ROOT) : null;
    }

    static <E extends Enum<E>> E parseEnumFilter(String raw, Class<E> enumType, String fieldName) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return Enum.valueOf(enumType, normalized);
        } catch (IllegalArgumentException ex) {
            String allowed = Arrays.stream(enumType.getEnumConstants())
                    .map(Enum::name)
                    .collect(Collectors.joining(", "));
            throw new InvalidRequestException(
                    "Invalid value for " + fieldName + ": '" + raw.trim() + "'. Allowed values: " + allowed
            );
        }
    }
}
