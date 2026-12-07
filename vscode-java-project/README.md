# SubAudit — VS Code Local Workspace (Java Spring Boot + Apache PDFBox + Spring Batch)

Privacy-first subscription and micro-spend leak detector that runs 100% locally on your machine with zero cloud uploads.

## Tech Stack
- **Java 21 + Spring Boot 3.4** (`SubAuditApplication`)
- **Apache PDFBox 3.0.3** (`PdfStatementParserService`) — local PDF bank statement extraction
- **Regex/NLP Engine** (`MerchantNormalizerService`) — cleans UPI AutoPay, SI/ACH, Razorpay, and card descriptors
- **Spring Batch 5** (`StatementBatchConfig`) — chunked CSV/statement ingestion into local H2 storage
- **3-Day Pre-Renewal Scheduler** (`RenewalAlertScheduler`) — flags upcoming renewals 3 days ahead

## Run in VS Code
1. Extract `subaudit-vscode-springboot.zip` and open the folder in **VS Code** (`File -> Open Folder...`).
2. Install recommended extensions when prompted (`Extension Pack for Java`, `Spring Boot Extension Pack`).
3. Press **F5** (uses `.vscode/launch.json`) or run in the VS Code terminal:
   ```bash
   mvn spring-boot:run
   ```
4. Local API runs strictly on `http://127.0.0.1:8080`:
   - `POST /api/audit/upload-pdf` — parse a local bank statement PDF via Apache PDFBox
   - `GET /api/audit/subscriptions` — list detected subscriptions, price hikes & trial traps
   - `GET /api/audit/alerts/upcoming?alertWindowDays=3` — list 3-day pre-renewal alerts
