package com.mepms.modules.masterdata.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.masterdata.api.dto.MaterialCategoryDtos.CreateMaterialCategoryRequest;
import com.mepms.modules.masterdata.api.dto.MaterialCategoryDtos.MaterialCategoryResponse;
import com.mepms.modules.masterdata.api.dto.MaterialCategoryDtos.UpdateMaterialCategoryRequest;
import com.mepms.modules.masterdata.domain.MaterialCategory;
import com.mepms.modules.masterdata.domain.MaterialType;
import com.mepms.modules.masterdata.infrastructure.MaterialCategoryRepository;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class MaterialCategoryService {

    private static final String ENTITY_TYPE = "MaterialCategory";

    private final MaterialCategoryRepository materialCategoryRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<MaterialCategoryResponse> list(String search, String materialType, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        MaterialType parsedType = MasterDataSupport.parseEnumFilter(materialType, MaterialType.class, "materialType");
        return materialCategoryRepository.search(searchPattern, parsedType, active, pageable)
                .map(MaterialCategoryResponse::from);
    }

    @Transactional(readOnly = true)
    public MaterialCategoryResponse getById(Long id) {
        MaterialCategory entity = materialCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));
        return MaterialCategoryResponse.from(entity);
    }

    @Transactional
    public MaterialCategoryResponse create(CreateMaterialCategoryRequest request) {
        String code = MasterDataSupport.normalizeCode(request.code());
        String name = MasterDataSupport.normalizeRequiredText(request.name());

        if (materialCategoryRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Material category code already exists: " + code);
        }
        if (materialCategoryRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Material category name already exists: " + name);
        }

        MaterialCategory entity = MaterialCategory.builder()
                .code(code)
                .name(name)
                .materialType(request.materialType())
                .description(MasterDataSupport.normalizeOptionalText(request.description()))
                .active(true)
                .build();

        MaterialCategory saved = materialCategoryRepository.saveAndFlush(entity);
        MaterialCategoryResponse response = MaterialCategoryResponse.from(saved);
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
    public MaterialCategoryResponse update(Long id, UpdateMaterialCategoryRequest request) {
        MaterialCategory entity = materialCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        MaterialCategoryResponse before = MaterialCategoryResponse.from(entity);
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        if (materialCategoryRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("Material category name already exists: " + name);
        }

        entity.setName(name);
        entity.setMaterialType(request.materialType());
        entity.setDescription(MasterDataSupport.normalizeOptionalText(request.description()));

        MaterialCategory saved = materialCategoryRepository.saveAndFlush(entity);
        MaterialCategoryResponse after = MaterialCategoryResponse.from(saved);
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
    public MaterialCategoryResponse updateStatus(Long id, boolean active) {
        MaterialCategory entity = materialCategoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        boolean previous = entity.isActive();
        entity.setActive(active);
        MaterialCategory saved = materialCategoryRepository.saveAndFlush(entity);

        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                Map.of("active", active)
        );
        return MaterialCategoryResponse.from(saved);
    }
}
