import JSZip from 'jszip';

import pomXml from '../../vscode-java-project/pom.xml?raw';
import readmeMd from '../../vscode-java-project/README.md?raw';
import launchJson from '../../vscode-java-project/.vscode/launch.json?raw';
import tasksJson from '../../vscode-java-project/.vscode/tasks.json?raw';
import extensionsJson from '../../vscode-java-project/.vscode/extensions.json?raw';
import appProperties from '../../vscode-java-project/src/main/resources/application.properties?raw';
import appJava from '../../vscode-java-project/src/main/java/com/subaudit/SubAuditApplication.java?raw';
import rawTxnJava from '../../vscode-java-project/src/main/java/com/subaudit/model/RawTransaction.java?raw';
import detectedSubJava from '../../vscode-java-project/src/main/java/com/subaudit/model/DetectedSubscription.java?raw';
import normalizerJava from '../../vscode-java-project/src/main/java/com/subaudit/service/MerchantNormalizerService.java?raw';
import pdfParserJava from '../../vscode-java-project/src/main/java/com/subaudit/service/PdfStatementParserService.java?raw';
import leakServiceJava from '../../vscode-java-project/src/main/java/com/subaudit/service/LeakDetectionService.java?raw';
import batchConfigJava from '../../vscode-java-project/src/main/java/com/subaudit/batch/StatementBatchConfig.java?raw';
import repoJava from '../../vscode-java-project/src/main/java/com/subaudit/repository/RawTransactionRepository.java?raw';
import schedulerJava from '../../vscode-java-project/src/main/java/com/subaudit/scheduler/RenewalAlertScheduler.java?raw';
import controllerJava from '../../vscode-java-project/src/main/java/com/subaudit/controller/StatementAuditController.java?raw';

export interface ProjectFileEntry {
  path: string;
  label: string;
  layer: 'VS Code Config' | 'Spring Boot & Batch' | 'PDFBox & NLP' | 'Maven & Docs';
  content: string;
}

export const VSCODE_PROJECT_FILES: ProjectFileEntry[] = [
  { path: 'README.md', label: 'README.md', layer: 'Maven & Docs', content: readmeMd },
  { path: 'pom.xml', label: 'pom.xml (Spring Boot + PDFBox + Batch)', layer: 'Maven & Docs', content: pomXml },
  { path: '.vscode/launch.json', label: '.vscode/launch.json', layer: 'VS Code Config', content: launchJson },
  { path: '.vscode/tasks.json', label: '.vscode/tasks.json', layer: 'VS Code Config', content: tasksJson },
  { path: '.vscode/extensions.json', label: '.vscode/extensions.json', layer: 'VS Code Config', content: extensionsJson },
  { path: 'src/main/resources/application.properties', label: 'application.properties', layer: 'Spring Boot & Batch', content: appProperties },
  { path: 'src/main/java/com/subaudit/SubAuditApplication.java', label: 'SubAuditApplication.java', layer: 'Spring Boot & Batch', content: appJava },
  { path: 'src/main/java/com/subaudit/service/PdfStatementParserService.java', label: 'PdfStatementParserService.java (PDFBox)', layer: 'PDFBox & NLP', content: pdfParserJava },
  { path: 'src/main/java/com/subaudit/service/MerchantNormalizerService.java', label: 'MerchantNormalizerService.java (Regex/NLP)', layer: 'PDFBox & NLP', content: normalizerJava },
  { path: 'src/main/java/com/subaudit/service/LeakDetectionService.java', label: 'LeakDetectionService.java', layer: 'PDFBox & NLP', content: leakServiceJava },
  { path: 'src/main/java/com/subaudit/batch/StatementBatchConfig.java', label: 'StatementBatchConfig.java (Spring Batch)', layer: 'Spring Boot & Batch', content: batchConfigJava },
  { path: 'src/main/java/com/subaudit/scheduler/RenewalAlertScheduler.java', label: 'RenewalAlertScheduler.java (3-Day Alerts)', layer: 'Spring Boot & Batch', content: schedulerJava },
  { path: 'src/main/java/com/subaudit/controller/StatementAuditController.java', label: 'StatementAuditController.java', layer: 'Spring Boot & Batch', content: controllerJava },
  { path: 'src/main/java/com/subaudit/model/RawTransaction.java', label: 'RawTransaction.java', layer: 'Spring Boot & Batch', content: rawTxnJava },
  { path: 'src/main/java/com/subaudit/model/DetectedSubscription.java', label: 'DetectedSubscription.java', layer: 'Spring Boot & Batch', content: detectedSubJava },
  { path: 'src/main/java/com/subaudit/repository/RawTransactionRepository.java', label: 'RawTransactionRepository.java', layer: 'Spring Boot & Batch', content: repoJava },
];

export async function generateVsCodeProjectZip(): Promise<Blob> {
  const zip = new JSZip();
  const root = zip.folder('subaudit-vscode-springboot');
  if (!root) throw new Error('Failed to create zip folder');

  for (const file of VSCODE_PROJECT_FILES) {
    root.file(file.path, file.content);
  }

  // Include a sample CSV statement so Spring Batch can ingest right away
  root.file(
    'sample-statement.csv',
    [
      'date,narration,debit,currency',
      '2026-09-09,UPI/NETFLIX.COM/8821901@okaxis,199.00,INR',
      '2026-10-09,UPI/NETFLIX.COM/8821902@okaxis,249.00,INR',
      '2026-11-09,UPI/NETFLIX.COM/9910421@okaxis,299.00,INR',
      '2026-11-01,SI-SWIGGY ONE TRIAL AUTH,2.00,INR',
      '2026-11-08,SI-SWIGGY ONE AUTOPAY,149.00,INR',
    ].join('\n')
  );

  return zip.generateAsync({ type: 'blob' });
}
