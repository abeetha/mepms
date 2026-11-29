package com.mepms.modules.masterdata.api;

import com.mepms.common.api.PageResponse;
import com.mepms.common.api.PaginationSupport;
import com.mepms.modules.masterdata.api.dto.ColorDtos.ColorResponse;
import com.mepms.modules.masterdata.api.dto.ColorDtos.CreateColorRequest;
import com.mepms.modules.masterdata.api.dto.ColorDtos.UpdateColorRequest;
import com.mepms.modules.masterdata.api.dto.MasterDataDtos.UpdateStatusRequest;
import com.mepms.modules.masterdata.application.ColorService;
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
@RequestMapping("/api/v1/colors")
@RequiredArgsConstructor
public class ColorController {

    private static final String NO_STORE = "no-store";
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "id",
            "code",
            "name",
            "active",
            "createdAt",
            "updatedAt"
    );
    private static final Sort DEFAULT_SORT = Sort.by(
            Sort.Order.asc("name"),
            Sort.Order.asc("id")
    );

    private final ColorService colorService;

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('MASTER_DATA_READ')")
    public ResponseEntity<PageResponse<ColorResponse>> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            Sort sort
    ) {
        Pageable pageable = PaginationSupport.toPageable(page, size, sort, ALLOWED_SORT_FIELDS, DEFAULT_SORT, "id");
        PageResponse<ColorResponse> response = PageResponse.from(
                colorService.list(search, active, pageable)
        );
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(response);
    }

    @GetMapping(value = "/{id}", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAuthority('MASTER_DATA_READ')")
    public ResponseEntity<ColorResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(colorService.getById(id));
    }

    @PostMapping(
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('MASTER_DATA_WRITE')")
    public ResponseEntity<ColorResponse> create(
            @Valid @RequestBody CreateColorRequest request
    ) {
        ColorResponse created = colorService.create(request);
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
    public ResponseEntity<ColorResponse> update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateColorRequest request
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(colorService.update(id, request));
    }

    @PatchMapping(
            value = "/{id}/status",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE
    )
    @PreAuthorize("hasAuthority('MASTER_DATA_WRITE')")
    public ResponseEntity<ColorResponse> updateStatus(
            @PathVariable Long id,
            @Valid @RequestBody UpdateStatusRequest request
    ) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CACHE_CONTROL, NO_STORE)
                .body(colorService.updateStatus(id, request.active()));
    }
}
