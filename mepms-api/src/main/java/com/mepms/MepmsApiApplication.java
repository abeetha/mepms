package com.mepms;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class MepmsApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(MepmsApiApplication.class, args);
    }
}
