package com.mepms.modules.identity.application;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.bootstrap.admin")
public record BootstrapAdminProperties(
        boolean enabled,
        String username,
        String email,
        String fullName,
        String password
) {

    @Override
    public String toString() {
        return "BootstrapAdminProperties[enabled=" + enabled
                + ", username=" + username
                + ", email=" + email
                + ", fullName=" + fullName
                + ", password=[REDACTED]]";
    }
}
