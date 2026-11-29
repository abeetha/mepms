package com.mepms.modules.masterdata.api.dto;

import jakarta.validation.constraints.NotNull;

public final class MasterDataDtos {

    private MasterDataDtos() {
    }

    public record UpdateStatusRequest(
            @NotNull(message = "Active status is required")
            Boolean active
    ) {
    }
}
