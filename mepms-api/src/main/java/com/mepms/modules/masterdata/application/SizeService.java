package com.mepms.modules.masterdata.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.masterdata.api.dto.SizeDtos.CreateSizeRequest;
import com.mepms.modules.masterdata.api.dto.SizeDtos.SizeResponse;
import com.mepms.modules.masterdata.api.dto.SizeDtos.UpdateSizeRequest;
import com.mepms.modules.masterdata.domain.Size;
import com.mepms.modules.masterdata.infrastructure.SizeRepository;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SizeService {

    private static final String ENTITY_TYPE = "Size";
    private static final int MAX_SIZE_GROUP_FILTER_LENGTH = 30;

    private final SizeRepository sizeRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<SizeResponse> list(String search, String sizeGroup, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        String normalizedGroup = PaginationSupport.normalizeExactFilter(
                sizeGroup,
                MAX_SIZE_GROUP_FILTER_LENGTH,
                "sizeGroup"
        );
        return sizeRepository.search(searchPattern, normalizedGroup, active, pageable)
                .map(SizeResponse::from);
    }

    @Transactional(readOnly = true)
    public SizeResponse getById(Long id) {
        Size entity = sizeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));
        return SizeResponse.from(entity);
    }

    @Transactional
    public SizeResponse create(CreateSizeRequest request) {
        String code = MasterDataSupport.normalizeCode(request.code());
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        String sizeGroup = MasterDataSupport.normalizeCode(request.sizeGroup());

        if (sizeRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Size code already exists: " + code);
        }

        Size entity = Size.builder()
                .code(code)
                .name(name)
                .sizeGroup(sizeGroup)
                .sortOrder(request.sortOrder())
                .description(MasterDataSupport.normalizeOptionalText(request.description()))
                .active(true)
                .build();

        Size saved = sizeRepository.saveAndFlush(entity);
        SizeResponse response = SizeResponse.from(saved);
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
    public SizeResponse update(Long id, UpdateSizeRequest request) {
        Size entity = sizeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        SizeResponse before = SizeResponse.from(entity);
        entity.setName(MasterDataSupport.normalizeRequiredText(request.name()));
        entity.setSizeGroup(MasterDataSupport.normalizeCode(request.sizeGroup()));
        entity.setSortOrder(request.sortOrder());
        entity.setDescription(MasterDataSupport.normalizeOptionalText(request.description()));

        Size saved = sizeRepository.saveAndFlush(entity);
        SizeResponse after = SizeResponse.from(saved);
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
    public SizeResponse updateStatus(Long id, boolean active) {
        Size entity = sizeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        boolean previous = entity.isActive();
        entity.setActive(active);
        Size saved = sizeRepository.saveAndFlush(entity);

        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                Map.of("active", active)
        );
        return SizeResponse.from(saved);
    }
}
