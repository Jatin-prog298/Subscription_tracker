package com.subaudit.service;

import com.subaudit.model.DetectedSubscription;
import com.subaudit.model.RawTransaction;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class LeakDetectionService {

    public List<DetectedSubscription> detect(List<RawTransaction> transactions, int alertWindowDays) {
        Map<String, List<RawTransaction>> grouped = new LinkedHashMap<>();
        for (RawTransaction tx : transactions) {
            grouped.computeIfAbsent(tx.getMerchantKey() + "__" + tx.getCurrency(), k -> new ArrayList<>()).add(tx);
        }

        LocalDate today = LocalDate.now();
        List<DetectedSubscription> detected = new ArrayList<>();

        for (List<RawTransaction> group : grouped.values()) {
            if (group.size() < 2) continue;
            group.sort(Comparator.comparing(RawTransaction::getTxnDate));

            RawTransaction first = group.get(0);
            RawTransaction last = group.get(group.size() - 1);
            boolean trialTrap = first.getAmount().compareTo(new BigDecimal("15")) <= 0
                    && group.get(1).getAmount().compareTo(first.getAmount().multiply(new BigDecimal("5"))) >= 0;

            List<RawTransaction> regular = trialTrap ? group.subList(1, group.size()) : group;
            BigDecimal baseline = regular.get(0).getAmount();
            BigDecimal latest = last.getAmount();

            Double hikePct = null;
            BigDecimal prevAmt = regular.size() >= 2 ? regular.get(regular.size() - 2).getAmount() : null;
            if (latest.compareTo(baseline.multiply(new BigDecimal("1.01"))) > 0) {
                hikePct = latest.subtract(baseline)
                        .divide(baseline, 4, RoundingMode.HALF_UP)
                        .multiply(new BigDecimal("100"))
                        .doubleValue();
            }

            long avgInterval = 30;
            if (regular.size() >= 2) {
                long totalDays = ChronoUnit.DAYS.between(regular.get(0).getTxnDate(), last.getTxnDate());
                avgInterval = Math.max(7, totalDays / Math.max(1, regular.size() - 1));
            }

            String cadence = avgInterval <= 9 ? "Weekly" : avgInterval <= 38 ? "Monthly" : "Annual";
            long cycleDays = cadence.equals("Weekly") ? 7 : cadence.equals("Annual") ? 365 : 30;
            BigDecimal multiplier = cadence.equals("Weekly") ? new BigDecimal("52")
                    : cadence.equals("Annual") ? BigDecimal.ONE : new BigDecimal("12");

            LocalDate nextRenewal = last.getTxnDate().plusDays(cycleDays);
            while (nextRenewal.isBefore(today.minusDays(1))) {
                nextRenewal = nextRenewal.plusDays(cycleDays);
            }
            long daysUntil = ChronoUnit.DAYS.between(today, nextRenewal);
            boolean dueSoon = daysUntil >= 0 && daysUntil <= alertWindowDays;

            List<String> flags = new ArrayList<>();
            if (hikePct != null) flags.add("price_hike");
            if (trialTrap) flags.add("trial_trap");
            if (dueSoon) flags.add("due_soon");

            detected.add(new DetectedSubscription(
                    last.getMerchantKey(),
                    last.getNormalizedMerchant(),
                    last.getCategory(),
                    last.getPaymentRail(),
                    cadence,
                    last.getCurrency(),
                    latest,
                    prevAmt,
                    hikePct,
                    trialTrap,
                    latest.compareTo(new BigDecimal("350")) <= 0 && group.size() >= 3,
                    latest.multiply(multiplier),
                    last.getTxnDate(),
                    nextRenewal,
                    daysUntil,
                    dueSoon,
                    flags
            ));
        }
        return detected;
    }
}
