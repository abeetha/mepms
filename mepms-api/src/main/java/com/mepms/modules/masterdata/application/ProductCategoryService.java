package com.mepms.modules.masterdata.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.masterdata.api.dto.ProductCategoryDtos.CreateProductCategoryRequest;
import com.mepms.modules.masterdata.api.dto.ProductCategoryDtos.ProductCategoryResponse;
import com.mepms.modules.masterdata.api.dto.ProductCategoryDtos.UpdateProductCategoryRequest;
import com.mepms.modules.masterdata.domain.ProductCategory;
import com.mepms.modules.masterdata.infrastructure.ProductCategoryRepository;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProductCategoryService {

    private static final String ENTITY_TYPE = "ProductCategory";

    private final ProductCategoryRepository productCategoryRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<ProductCategoryResponse> list(String search, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        return productCategoryRepository.search(searchPattern, active, pageable)
                .map(ProductCategoryResponse::from);
    }

    @Transactional(readOnly = true)
    public ProductCategoryResponse getById(Long id) {
        ProductCategory entity = productCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));
        return ProductCategoryResponse.from(entity);
    }

    @Transactional
    public ProductCategoryResponse create(CreateProductCategoryRequest request) {
        String code = MasterDataSupport.normalizeCode(request.code());
        String name = MasterDataSupport.normalizeRequiredText(request.name());

        if (productCategoryRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Product category code already exists: " + code);
        }
        if (productCategoryRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Product category name already exists: " + name);
        }

        ProductCategory entity = ProductCategory.builder()
                .code(code)
                .name(name)
                .description(MasterDataSupport.normalizeOptionalText(request.description()))
                .active(true)
                .build();

        ProductCategory saved = productCategoryRepository.saveAndFlush(entity);
        ProductCategoryResponse response = ProductCategoryResponse.from(saved);
        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "CREATE",
                null,
                response
        );
        return response;
    }

    @Transactional
    public ProductCategoryResponse update(Long id, UpdateProductCategoryRequest request) {
        ProductCategory entity = productCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        ProductCategoryResponse before = ProductCategoryResponse.from(entity);
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        if (productCategoryRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("Product category name already exists: " + name);
        }

        entity.setName(name);
        entity.setDescription(MasterDataSupport.normalizeOptionalText(request.description()));

        ProductCategory saved = productCategoryRepository.saveAndFlush(entity);
        ProductCategoryResponse after = ProductCategoryResponse.from(saved);
        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "UPDATE",
                before,
                after
        );
        return after;
    }

    @Transactional
    public ProductCategoryResponse updateStatus(Long id, boolean active) {
        ProductCategory entity = productCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        boolean previous = entity.isActive();
        entity.setActive(active);
        ProductCategory saved = productCategoryRepository.saveAndFlush(entity);

        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                Map.of("active", active)
        );
        return ProductCategoryResponse.from(saved);
    }
}
