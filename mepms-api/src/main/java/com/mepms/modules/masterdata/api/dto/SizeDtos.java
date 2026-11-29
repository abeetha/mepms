package com.mepms.modules.masterdata.api.dto;

import com.mepms.modules.masterdata.domain.Size;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

public final class SizeDtos {

    private SizeDtos() {
    }

    public record SizeResponse(
            Long id,
            String code,
            String name,
            String sizeGroup,
            int sortOrder,
            String description,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static SizeResponse from(Size entity) {
            return new SizeResponse(
                    entity.getId(),
                    entity.getCode(),
                    entity.getName(),
                    entity.getSizeGroup(),
                    entity.getSortOrder() != null ? entity.getSortOrder() : 0,
                    entity.getDescription(),
                    entity.isActive(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record CreateSizeRequest(
            @NotBlank(message = "Size code is required")
            @jakarta.validation.constraints.Size(min = 1, max = 20, message = "Size code must be between 1 and 20 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9._/-]+$",
                    message = "Size code may only contain letters, digits, dots, underscores, slashes, and hyphens"
            )
            String code,
            @NotBlank(message = "Size name is required")
            @jakarta.validation.constraints.Size(max = 60, message = "Size name must not exceed 60 characters")
            String name,
            @NotBlank(message = "Size group is required")
            @jakarta.validation.constraints.Size(min = 2, max = 30, message = "Size group must be between 2 and 30 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "Size group may only contain letters, digits, underscores, and hyphens"
            )
            String sizeGroup,
            @NotNull(message = "Sort order is required")
            @Min(value = 0, message = "Sort order must be zero or greater")
            Integer sortOrder,
            @jakarta.validation.constraints.Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }

    public record UpdateSizeRequest(
            @NotBlank(message = "Size name is required")
            @jakarta.validation.constraints.Size(max = 60, message = "Size name must not exceed 60 characters")
            String name,
            @NotBlank(message = "Size group is required")
            @jakarta.validation.constraints.Size(min = 2, max = 30, message = "Size group must be between 2 and 30 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "Size group may only contain letters, digits, underscores, and hyphens"
            )
            String sizeGroup,
            @NotNull(message = "Sort order is required")
            @Min(value = 0, message = "Sort order must be zero or greater")
            Integer sortOrder,
            @jakarta.validation.constraints.Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }
}
