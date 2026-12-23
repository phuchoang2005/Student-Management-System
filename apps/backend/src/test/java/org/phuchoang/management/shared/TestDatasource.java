package org.phuchoang.management.shared;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.mysql.MySQLContainer;

/** One MySQL server per test JVM, with a fresh Flyway-managed database per Spring context. */
final class TestDatasource {

    private static final AtomicInteger NEXT_DATABASE = new AtomicInteger();
    private static final MySQLContainer MYSQL = new MySQLContainer("mysql:8.4")
            .withUsername("root")
            .withPassword(UUID.randomUUID().toString());

    static {
        // Testcontainers cleans up at JVM exit. A class-scoped @Container would stop too early.
        MYSQL.start();
    }

    private TestDatasource() {}

    static void bind(DynamicPropertyRegistry registry) {
        // Allocate once per context, since Spring may evaluate a property supplier multiple times.
        // Match production's UTC setting even when the test JVM runs in another time zone.
        String url = "jdbc:mysql://%s:%d/test_%d?createDatabaseIfNotExist=true&serverTimezone=UTC"
                .formatted(MYSQL.getHost(), MYSQL.getFirstMappedPort(), NEXT_DATABASE.incrementAndGet());
        registry.add("spring.datasource.url", () -> url);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
    }
}
