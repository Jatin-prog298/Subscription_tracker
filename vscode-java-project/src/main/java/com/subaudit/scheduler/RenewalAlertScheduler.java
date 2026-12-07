package com.subaudit.scheduler;

import com.subaudit.model.DetectedSubscription;
import com.subaudit.repository.RawTransactionRepository;
import com.subaudit.service.LeakDetectionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class RenewalAlertScheduler {

    private static final Logger log = LoggerFactory.getLogger(RenewalAlertScheduler.class);
    private final RawTransactionRepository repository;
    private final LeakDetectionService detectionService;

    public RenewalAlertScheduler(RawTransactionRepository repository, LeakDetectionService detectionService) {
        this.repository = repository;
        this.detectionService = detectionService;
    }

    @Scheduled(cron = "0 0 9 * * *")
    public void checkThreeDayRenewals() {
        List<DetectedSubscription> upcoming = detectionService.detect(repository.findAll(), 3)
                .stream()
                .filter(DetectedSubscription::dueWithinAlertWindow)
                .toList();

        for (DetectedSubscription sub : upcoming) {
            log.info("[SubAudit 3-Day Alert] {} ({}) renews on {} ({} days left)",
                    sub.displayName(), sub.latestAmount(), sub.nextRenewalDate(), sub.daysUntilRenewal());
        }
    }
}
