package com.subaudit.service;

import com.subaudit.model.RawTransaction;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class PdfStatementParserService {

    private static final Pattern ROW_PATTERN = Pattern.compile(
            "^(\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{1,2}[-/]\\d{1,2}[-/]\\d{2,4})\\s+(.+?)\\s+((?:₹|Rs\\.?|INR|\\$|USD)?\\s*[\\d,]+(?:\\.\\d{1,2})?)(?:\\s+[\\d,]+\\.\\d{2})?$",
            Pattern.CASE_INSENSITIVE
    );

    private final MerchantNormalizerService normalizer;

    public PdfStatementParserService(MerchantNormalizerService normalizer) {
        this.normalizer = normalizer;
    }

    public List<RawTransaction> parsePdf(MultipartFile file) throws IOException {
        try (PDDocument document = Loader.loadPDF(file.getBytes())) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String fullText = stripper.getText(document);
            return parseLines(fullText.split("\\r?\\n"), "PDF");
        }
    }

    public List<RawTransaction> parseLines(String[] lines, String sourceType) {
        List<RawTransaction> results = new ArrayList<>();
        String docCurrency = String.join(" ", lines).contains("$") ? "USD" : "INR";

        for (String rawLine : lines) {
            String line = rawLine.replaceAll("\\s+", " ").trim();
            if (line.isEmpty() || line.toLowerCase().contains("opening balance") || line.toLowerCase().contains("salary")) {
                continue;
            }
            Matcher m = ROW_PATTERN.matcher(line);
            if (!m.find()) continue;

            LocalDate date = parseDate(m.group(1));
            String desc = m.group(2).trim();
            BigDecimal amount = new BigDecimal(m.group(3).replaceAll("[^0-9.]", ""));
            var norm = normalizer.normalize(desc);

            RawTransaction tx = new RawTransaction();
            tx.setTxnDate(date);
            tx.setRawDescription(desc);
            tx.setMerchantKey(norm.key());
            tx.setNormalizedMerchant(norm.displayName());
            tx.setCategory(norm.category());
            tx.setPaymentRail(norm.paymentRail());
            tx.setAmount(amount);
            tx.setCurrency(docCurrency);
            tx.setSourceType(sourceType);
            results.add(tx);
        }
        return results;
    }

    private LocalDate parseDate(String raw) {
        String clean = raw.replace('/', '-');
        if (clean.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            return LocalDate.parse(clean, DateTimeFormatter.ISO_LOCAL_DATE);
        }
        return LocalDate.parse(clean, DateTimeFormatter.ofPattern("dd-MM-yyyy"));
    }
}
