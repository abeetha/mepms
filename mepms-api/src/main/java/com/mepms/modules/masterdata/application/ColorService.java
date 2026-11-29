package com.mepms.modules.masterdata.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.masterdata.api.dto.ColorDtos.ColorResponse;
import com.mepms.modules.masterdata.api.dto.ColorDtos.CreateColorRequest;
import com.mepms.modules.masterdata.api.dto.ColorDtos.UpdateColorRequest;
import com.mepms.modules.masterdata.domain.Color;
import com.mepms.modules.masterdata.infrastructure.ColorRepository;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ColorService {

    private static final String ENTITY_TYPE = "Color";

    private final ColorRepository colorRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<ColorResponse> list(String search, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        return colorRepository.search(searchPattern, active, pageable)
                .map(ColorResponse::from);
    }

    @Transactional(readOnly = true)
    public ColorResponse getById(Long id) {
        Color entity = colorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));
        return ColorResponse.from(entity);
    }

    @Transactional
    public ColorResponse create(CreateColorRequest request) {
        String code = MasterDataSupport.normalizeCode(request.code());
        String name = MasterDataSupport.normalizeRequiredText(request.name());

        if (colorRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Color code already exists: " + code);
        }
        if (colorRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Color name already exists: " + name);
        }

        Color entity = Color.builder()
                .code(code)
                .name(name)
                .hexCode(MasterDataSupport.normalizeOptionalUpper(request.hexCode()))
                .pantoneCode(MasterDataSupport.normalizeOptionalText(request.pantoneCode()))
                .description(MasterDataSupport.normalizeOptionalText(request.description()))
                .active(true)
                .build();

        Color saved = colorRepository.saveAndFlush(entity);
        ColorResponse response = ColorResponse.from(saved);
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
    public ColorResponse update(Long id, UpdateColorRequest request) {
        Color entity = colorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        ColorResponse before = ColorResponse.from(entity);
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        if (colorRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("Color name already exists: " + name);
        }

        entity.setName(name);
        entity.setHexCode(MasterDataSupport.normalizeOptionalUpper(request.hexCode()));
        entity.setPantoneCode(MasterDataSupport.normalizeOptionalText(request.pantoneCode()));
        entity.setDescription(MasterDataSupport.normalizeOptionalText(request.description()));

        Color saved = colorRepository.saveAndFlush(entity);
        ColorResponse after = ColorResponse.from(saved);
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
    public ColorResponse updateStatus(Long id, boolean active) {
        Color entity = colorRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        boolean previous = entity.isActive();
        entity.setActive(active);
        Color saved = colorRepository.saveAndFlush(entity);

        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                Map.of("active", active)
        );
        return ColorResponse.from(saved);
    }
}
