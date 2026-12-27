package com.example.app;

import com.example.mail.Mailer;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;

@Configuration
@ComponentScan // looks in com.example.app and below
public class App {
    public static void main(String[] args) {
        var context = new AnnotationConfigApplicationContext(App.class);
        System.out.println(context.getBean(Mailer.class).send());
    }
}
