package com.subaudit.service;

import org.springframework.stereotype.Service;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class MerchantNormalizerService {

    public record NormalizedMerchant(String key, String displayName, String category, String paymentRail) {}

    private static final Map<Pattern, NormalizedMerchant> KNOWN_MERCHANTS = new LinkedHashMap<>();

    static {
        KNOWN_MERCHANTS.put(Pattern.compile("\\bnetflix\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("netflix", "Netflix", "Streaming", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bspotify\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("spotify", "Spotify", "Streaming", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\byoutube\\b|yt\\s*premium", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("youtube_premium", "YouTube Premium", "Streaming", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bswiggy\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("swiggy_one", "Swiggy One", "Delivery & Dining", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bzomato\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("zomato_gold", "Zomato Gold", "Delivery & Dining", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bapple\\.com/bill\\b|\\bicloud\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("apple_services", "Apple Services / iCloud", "Cloud & Storage", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bopenai\\b|\\bchatgpt\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("openai_chatgpt", "ChatGPT Plus (OpenAI)", "AI & Productivity", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\badobe\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("adobe_cc", "Adobe Creative Cloud", "AI & Productivity", ""));
        KNOWN_MERCHANTS.put(Pattern.compile("\\bblinkit\\b", Pattern.CASE_INSENSITIVE),
                new NormalizedMerchant("blinkit", "Blinkit Micro-Orders", "Micro-Spend", ""));
    }

    public String detectPaymentRail(String rawDescription) {
        String s = rawDescription.toLowerCase();
        if (s.contains("@ok") || s.contains("@ybl") || s.contains("upi/") || s.contains("upi-")) {
            return "UPI AutoPay";
        }
        if (s.contains("ach") || s.contains("nach") || s.startsWith("si-")) {
            return "ACH / SI";
        }
        if (s.contains("autopay") || s.contains("mandate")) {
            return "UPI AutoPay";
        }
        if (s.contains("*") || s.contains(".com/bill") || s.contains("visa") || s.contains("card")) {
            return "Card Mandate";
        }
        return "Bank Debit";
    }

    public NormalizedMerchant normalize(String rawDescription) {
        String rail = detectPaymentRail(rawDescription);
        for (Map.Entry<Pattern, NormalizedMerchant> entry : KNOWN_MERCHANTS.entrySet()) {
            if (entry.getKey().matcher(rawDescription).find()) {
                NormalizedMerchant m = entry.getValue();
                return new NormalizedMerchant(m.key(), m.displayName(), m.category(), rail);
            }
        }
        String cleaned = rawDescription
                .replaceAll("(?i)^(upi|ach\\s*d|nach|si|pos)[\\s:/-]+", "")
                .replaceAll("[a-zA-Z0-9._-]+@[a-zA-Z0-9]+", "")
                .replaceAll("\\b\\d{6,}\\b", "")
                .replaceAll("[*_/|]+", " ")
                .replaceAll("\\s{2,}", " ")
                .trim();
        String key = cleaned.toLowerCase().replaceAll("[^a-z0-9]+", "_");
        return new NormalizedMerchant(key.isEmpty() ? "merchant" : key, cleaned.isEmpty() ? "Recurring Merchant" : cleaned, "Other Subscriptions", rail);
    }
}
