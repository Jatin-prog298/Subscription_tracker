package com.subaudit.model;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record DetectedSubscription(
    String merchantKey,
    String displayName,
    String category,
    String paymentRail,
    String cadence,
    String currency,
    BigDecimal latestAmount,
    BigDecimal previousAmount,
    Double priceHikePercent,
    boolean trialTrap,
    boolean microSpendLeak,
    BigDecimal annualProjectedSpend,
    LocalDate lastChargedDate,
    LocalDate nextRenewalDate,
    long daysUntilRenewal,
    boolean dueWithinAlertWindow,
    List<String> flags
) {}
