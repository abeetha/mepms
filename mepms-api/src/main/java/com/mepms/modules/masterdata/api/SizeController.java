package com.mepms.modules.masterdata.api;

import com.mepms.common.api.PageResponse;
import com.mepms.common.api.PaginationSupport;
import com.mepms.modules.masterdata.api.dto.MasterDataDtos.UpdateStatusRequest;
import com.mepms.modules.masterdata.api.dto.SizeDtos.CreateSizeRequest;
import com.mepms.modules.masterdata.api.dto.SizeDtos.SizeResponse;
import com.mepms.modules.masterdata.api.dto.SizeDtos.UpdateSizeRequest;
import com.mepms.modules.masterdata.application.SizeService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/api/v1/sizes")
@RequiredArgsConstructor
public class SizeController {

    private static final String NO_STORE = "no-store";
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id",
            "code",
            "name",
            "sizeGroup",
            "sortOrder",
            "active",
            "createdAt",
            "updatedAt"
    );
    private static final Sort DEFAULT_SORT = Sort.by(
            Sort.Order.asc("sizeGroup"),
            Sort.Order.asc("sortOrder"),
            Sort.Order.asc("code"),
            Sort.Order.asc("id")
    );

    private final SizeService sizeService;

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('MASTER_DATA_READ')")
    public ResponseEntity<PageResponse<SizeResponse>> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String sizeGroup,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            Sort sort
    ) {
        Pageable pageable = PaginationSupport.toPageable(page, size, sort, ALLOWED_SORT_FIELDS, DEFAULT_SORT, "id");
        PageResponse<SizeResponse> response = PageResponse.from(
                sizeService.list(search, sizeGroup, active, pageable)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(response);
    }

    @GetMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('MASTER_DATA_READ')")
    public ResponseEntity<SizeResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(sizeService.getById(id));
    }

    @PostMapping(
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('MASTER_DATA_WRITE')")
    public ResponseEntity<SizeResponse> create(
            @Valid @RequestBody CreateSizeRequest request
    ) {
        SizeResponse created = sizeService.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location)
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(created);
    }

    @PutMapping(
            value = "/{id}",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('MASTER_DATA_WRITE')")
    public ResponseEntity<SizeResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateSizeRequest request
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(sizeService.update(id, request));
    }

    @PatchMapping(
            value = "/{id}/status",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('MASTER_DATA_WRITE')")
    public ResponseEntity<SizeResponse> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStatusRequest request
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(sizeService.updateStatus(id, request.active()));
    }
}
