package com.subaudit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SubAuditApplication {
    public static void main(String[] args) {
        SpringApplication.run(SubAuditApplication.class, args);
    }
}
