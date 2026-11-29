package com.mepms.modules.masterdata.api.dto;

import com.mepms.modules.masterdata.domain.UnitOfMeasurement;
import com.mepms.modules.masterdata.domain.UomCategory;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class UnitOfMeasurementDtos {

    private UnitOfMeasurementDtos() {
    }

    public record UnitOfMeasurementResponse(
            Long id,
            String code,
            String name,
            String symbol,
            UomCategory category,
            int decimalPrecision,
            String description,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static UnitOfMeasurementResponse from(UnitOfMeasurement entity) {
            return new UnitOfMeasurementResponse(
                    entity.getId(),
                    entity.getCode(),
                    entity.getName(),
                    entity.getSymbol(),
                    entity.getCategory(),
                    entity.getDecimalPrecision() != null ? entity.getDecimalPrecision().intValue() : 0,
                    entity.getDescription(),
                    entity.isActive(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record CreateUnitOfMeasurementRequest(
            @NotBlank(message = "UoM code is required")
            @Size(min = 1, max = 20, message = "UoM code must be between 1 and 20 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "UoM code may only contain letters, digits, underscores, and hyphens"
            )
            String code,
            @NotBlank(message = "UoM name is required")
            @Size(max = 100, message = "UoM name must not exceed 100 characters")
            String name,
            @NotBlank(message = "UoM symbol is required")
            @Size(max = 15, message = "UoM symbol must not exceed 15 characters")
            String symbol,
            @NotNull(message = "UoM category is required")
            UomCategory category,
            @NotNull(message = "Decimal precision is required")
            @Min(value = 0, message = "Decimal precision must be between 0 and 4")
            @Max(value = 4, message = "Decimal precision must be between 0 and 4")
            Integer decimalPrecision,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }

    public record UpdateUnitOfMeasurementRequest(
            @NotBlank(message = "UoM name is required")
            @Size(max = 100, message = "UoM name must not exceed 100 characters")
            String name,
            @NotBlank(message = "UoM symbol is required")
            @Size(max = 15, message = "UoM symbol must not exceed 15 characters")
            String symbol,
            @NotNull(message = "UoM category is required")
            UomCategory category,
            @NotNull(message = "Decimal precision is required")
            @Min(value = 0, message = "Decimal precision must be between 0 and 4")
            @Max(value = 4, message = "Decimal precision must be between 0 and 4")
            Integer decimalPrecision,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }
}
