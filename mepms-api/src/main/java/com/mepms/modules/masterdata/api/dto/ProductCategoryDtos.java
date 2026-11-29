package com.mepms.modules.masterdata.api.dto;

import com.mepms.modules.masterdata.domain.ProductCategory;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class ProductCategoryDtos {

    private ProductCategoryDtos() {
    }

    public record ProductCategoryResponse(
            Long id,
            String code,
            String name,
            String description,
            boolean active,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static ProductCategoryResponse from(ProductCategory entity) {
            return new ProductCategoryResponse(
                    entity.getId(),
                    entity.getCode(),
                    entity.getName(),
                    entity.getDescription(),
                    entity.isActive(),
                    entity.getCreatedAt(),
                    entity.getUpdatedAt()
            );
        }
    }

    public record CreateProductCategoryRequest(
            @NotBlank(message = "Product category code is required")
            @Size(min = 2, max = 40, message = "Product category code must be between 2 and 40 characters")
            @Pattern(
                    regexp = "^[A-Za-z0-9_-]+$",
                    message = "Product category code may only contain letters, digits, underscores, and hyphens"
            )
            String code,
            @NotBlank(message = "Product category name is required")
            @Size(max = 100, message = "Product category name must not exceed 100 characters")
            String name,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }

    public record UpdateProductCategoryRequest(
            @NotBlank(message = "Product category name is required")
            @Size(max = 100, message = "Product category name must not exceed 100 characters")
            String name,
            @Size(max = 255, message = "Description must not exceed 255 characters")
            String description
    ) {
    }
}
