package io.github.nalugao.rfcstudio;

import io.github.nalugao.rfcstudio.config.AppProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
public class RfcStudioApplication {

    public static void main(String[] args) {
        SpringApplication.run(RfcStudioApplication.class, args);
    }
}
