package com.mepms.modules.masterdata.api.dto;

import com.mepms.modules.masterdata.domain.MaterialCategory;
import com.mepms.modules.masterdata.domain.MaterialType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class MaterialCategoryDtos {

    private MaterialCategoryDtos() {
    }

    public record MaterialCategoryResponse(
            Long id,
            String code,
            String name,
            MaterialType materialType,
            String description,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static MaterialCategoryResponse from(MaterialCategory entity) {
            return new MaterialCategoryResponse(
                    entity.getId(),
                    entity.getCode(),
                    entity.getName(),
                    entity.getMaterialType(),
                    entity.getDescription(),
                    entity.isActive(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record CreateMaterialCategoryRequest(
            @NotBlank(message = "Material category code is required")
            @Size(min = 2, max = 40, message = "Material category code must be between 2 and 40 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "Material category code may only contain letters, digits, underscores, and hyphens"
            )
            String code,
            @NotBlank(message = "Material category name is required")
            @Size(max = 100, message = "Material category name must not exceed 100 characters")
            String name,
            @NotNull(message = "Material type is required")
            MaterialType materialType,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }

    public record UpdateMaterialCategoryRequest(
            @NotBlank(message = "Material category name is required")
            @Size(max = 100, message = "Material category name must not exceed 100 characters")
            String name,
            @NotNull(message = "Material type is required")
            MaterialType materialType,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }
}
