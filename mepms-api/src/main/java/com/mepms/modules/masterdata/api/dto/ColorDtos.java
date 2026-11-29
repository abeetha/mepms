package com.mepms.modules.masterdata.api.dto;

import com.mepms.modules.masterdata.domain.Color;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class ColorDtos {

    private ColorDtos() {
    }

    public record ColorResponse(
            Long id,
            String code,
            String name,
            String hexCode,
            String pantoneCode,
            String description,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static ColorResponse from(Color entity) {
            return new ColorResponse(
                    entity.getId(),
                    entity.getCode(),
                    entity.getName(),
                    entity.getHexCode(),
                    entity.getPantoneCode(),
                    entity.getDescription(),
                    entity.isActive(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record CreateColorRequest(
            @NotBlank(message = "Color code is required")
            @Size(min = 1, max = 30, message = "Color code must be between 1 and 30 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "Color code may only contain letters, digits, underscores, and hyphens"
            )
            String code,
            @NotBlank(message = "Color name is required")
            @Size(max = 100, message = "Color name must not exceed 100 characters")
            String name,
            @Pattern(
                    regexp = "^#[0-9A-Fa-f]{6}$",
                    message = "Hex code must follow #RRGGBB format (e.g. #1E3A5F)"
            )
            String hexCode,
            @Size(max = 40, message = "Pantone code must not exceed 40 characters")
            String pantoneCode,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }

    public record UpdateColorRequest(
            @NotBlank(message = "Color name is required")
            @Size(max = 100, message = "Color name must not exceed 100 characters")
            String name,
            @Pattern(
                    regexp = "^#[0-9A-Fa-f]{6}$",
                    message = "Hex code must follow #RRGGBB format (e.g. #1E3A5F)"
            )
            String hexCode,
            @Size(max = 40, message = "Pantone code must not exceed 40 characters")
            String pantoneCode,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }
}
