package com.subaudit.controller;

import com.subaudit.model.DetectedSubscription;
import com.subaudit.model.RawTransaction;
import com.subaudit.repository.RawTransactionRepository;
import com.subaudit.service.LeakDetectionService;
import com.subaudit.service.PdfStatementParserService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/audit")
@CrossOrigin(origins = "*")
public class StatementAuditController {

    private final PdfStatementParserService pdfParser;
    private final LeakDetectionService leakDetection;
    private final RawTransactionRepository repository;

    public StatementAuditController(
            PdfStatementParserService pdfParser,
            LeakDetectionService leakDetection,
            RawTransactionRepository repository) {
        this.pdfParser = pdfParser;
        this.leakDetection = leakDetection;
        this.repository = repository;
    }

    @PostMapping("/upload-pdf")
    public ResponseEntity<Map<String, Object>> uploadPdf(@RequestParam("file") MultipartFile file) throws IOException {
        List<RawTransaction> parsed = pdfParser.parsePdf(file);
        repository.saveAll(parsed);
        List<DetectedSubscription> subscriptions = leakDetection.detect(repository.findAll(), 3);
        return ResponseEntity.ok(Map.of(
                "parsedTransactions", parsed.size(),
                "subscriptions", subscriptions
        ));
    }

    @GetMapping("/subscriptions")
    public List<DetectedSubscription> listSubscriptions(@RequestParam(defaultValue = "3") int alertWindowDays) {
        return leakDetection.detect(repository.findAll(), alertWindowDays);
    }

    @GetMapping("/alerts/upcoming")
    public List<DetectedSubscription> upcomingAlerts(@RequestParam(defaultValue = "3") int alertWindowDays) {
        return leakDetection.detect(repository.findAll(), alertWindowDays).stream()
                .filter(DetectedSubscription::dueWithinAlertWindow)
                .toList();
    }
}
