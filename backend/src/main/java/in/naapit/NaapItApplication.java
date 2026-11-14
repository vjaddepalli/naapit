package in.naapit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class NaapItApplication {
    public static void main(String[] args) {
        var context = SpringApplication.run(NaapItApplication.class, args);
        if (context.getEnvironment().containsProperty("naapit.provision.email")
                || context.getEnvironment().containsProperty("naapit.map.email")) context.close();
    }
}
