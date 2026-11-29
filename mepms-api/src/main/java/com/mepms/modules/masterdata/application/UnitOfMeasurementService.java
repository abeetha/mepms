package com.mepms.modules.masterdata.application;

import com.mepms.common.api.PaginationSupport;
import com.mepms.common.audit.AuditService;
import com.mepms.common.exception.ConflictException;
import com.mepms.common.exception.ResourceNotFoundException;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.CreateUnitOfMeasurementRequest;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.UnitOfMeasurementResponse;
import com.mepms.modules.masterdata.api.dto.UnitOfMeasurementDtos.UpdateUnitOfMeasurementRequest;
import com.mepms.modules.masterdata.domain.UnitOfMeasurement;
import com.mepms.modules.masterdata.domain.UomCategory;
import com.mepms.modules.masterdata.infrastructure.UnitOfMeasurementRepository;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UnitOfMeasurementService {

    private static final String ENTITY_TYPE = "UnitOfMeasurement";

    private final UnitOfMeasurementRepository unitOfMeasurementRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public Page<UnitOfMeasurementResponse> list(String search, String category, Boolean active, Pageable pageable) {
        String searchPattern = PaginationSupport.toContainsLikePattern(search);
        UomCategory parsedCategory = MasterDataSupport.parseEnumFilter(category, UomCategory.class, "category");
        return unitOfMeasurementRepository.search(searchPattern, parsedCategory, active, pageable)
                .map(UnitOfMeasurementResponse::from);
    }

    @Transactional(readOnly = true)
    public UnitOfMeasurementResponse getById(Long id) {
        UnitOfMeasurement entity = unitOfMeasurementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));
        return UnitOfMeasurementResponse.from(entity);
    }

    @Transactional
    public UnitOfMeasurementResponse create(CreateUnitOfMeasurementRequest request) {
        String code = MasterDataSupport.normalizeCode(request.code());
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        String symbol = MasterDataSupport.normalizeRequiredText(request.symbol());

        if (unitOfMeasurementRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("UoM code already exists: " + code);
        }
        if (unitOfMeasurementRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("UoM name already exists: " + name);
        }

        UnitOfMeasurement entity = UnitOfMeasurement.builder()
                .code(code)
                .name(name)
                .symbol(symbol)
                .category(request.category())
                .decimalPrecision(request.decimalPrecision().shortValue())
                .description(MasterDataSupport.normalizeOptionalText(request.description()))
                .active(true)
                .build();

        UnitOfMeasurement saved = unitOfMeasurementRepository.saveAndFlush(entity);
        UnitOfMeasurementResponse response = UnitOfMeasurementResponse.from(saved);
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
    public UnitOfMeasurementResponse update(Long id, UpdateUnitOfMeasurementRequest request) {
        UnitOfMeasurement entity = unitOfMeasurementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        UnitOfMeasurementResponse before = UnitOfMeasurementResponse.from(entity);
        String name = MasterDataSupport.normalizeRequiredText(request.name());
        if (unitOfMeasurementRepository.existsByNameIgnoreCaseAndIdNot(name, id)) {
            throw new ConflictException("UoM name already exists: " + name);
        }

        entity.setName(name);
        entity.setSymbol(MasterDataSupport.normalizeRequiredText(request.symbol()));
        entity.setCategory(request.category());
        entity.setDecimalPrecision(request.decimalPrecision().shortValue());
        entity.setDescription(MasterDataSupport.normalizeOptionalText(request.description()));

        UnitOfMeasurement saved = unitOfMeasurementRepository.saveAndFlush(entity);
        UnitOfMeasurementResponse after = UnitOfMeasurementResponse.from(saved);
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
    public UnitOfMeasurementResponse updateStatus(Long id, boolean active) {
        UnitOfMeasurement entity = unitOfMeasurementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException(ENTITY_TYPE, id));

        boolean previous = entity.isActive();
        entity.setActive(active);
        UnitOfMeasurement saved = unitOfMeasurementRepository.saveAndFlush(entity);

        auditService.record(
                MasterDataSupport.AUDIT_MODULE_MASTER_DATA,
                ENTITY_TYPE,
                String.valueOf(saved.getId()),
                "STATUS_CHANGE",
                Map.of("active", previous),
                Map.of("active", active)
        );
        return UnitOfMeasurementResponse.from(saved);
    }
}
