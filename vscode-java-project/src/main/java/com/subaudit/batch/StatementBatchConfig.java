package com.subaudit.batch;

import com.subaudit.model.RawTransaction;
import com.subaudit.repository.RawTransactionRepository;
import com.subaudit.service.MerchantNormalizerService;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.Step;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.batch.item.ItemProcessor;
import org.springframework.batch.item.data.RepositoryItemWriter;
import org.springframework.batch.item.data.builder.RepositoryItemWriterBuilder;
import org.springframework.batch.item.file.FlatFileItemReader;
import org.springframework.batch.item.file.builder.FlatFileItemReaderBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.transaction.PlatformTransactionManager;

import java.math.BigDecimal;
import java.time.LocalDate;

@Configuration
public class StatementBatchConfig {

    public record CsvRow(String date, String narration, String debit, String currency) {}

    @Bean
    public FlatFileItemReader<CsvRow> csvStatementReader(
            @Value("${subaudit.batch.input-path:sample-statement.csv}") String path) {
        return new FlatFileItemReaderBuilder<CsvRow>()
                .name("csvStatementReader")
                .resource(new FileSystemResource(path))
                .linesToSkip(1)
                .delimited()
                .names("date", "narration", "debit", "currency")
                .targetType(CsvRow.class)
                .build();
    }

    @Bean
    public ItemProcessor<CsvRow, RawTransaction> transactionProcessor(MerchantNormalizerService normalizer) {
        return row -> {
            var norm = normalizer.normalize(row.narration());
            RawTransaction tx = new RawTransaction();
            tx.setTxnDate(LocalDate.parse(row.date().trim()));
            tx.setRawDescription(row.narration().trim());
            tx.setMerchantKey(norm.key());
            tx.setNormalizedMerchant(norm.displayName());
            tx.setCategory(norm.category());
            tx.setPaymentRail(norm.paymentRail());
            tx.setAmount(new BigDecimal(row.debit().replaceAll("[^0-9.]", "")));
            tx.setCurrency(row.currency() != null ? row.currency().trim() : "INR");
            tx.setSourceType("SPRING_BATCH_CSV");
            return tx;
        };
    }

    @Bean
    public RepositoryItemWriter<RawTransaction> transactionWriter(RawTransactionRepository repository) {
        return new RepositoryItemWriterBuilder<RawTransaction>()
                .repository(repository)
                .methodName("save")
                .build();
    }

    @Bean
    public Step ingestStatementStep(
            JobRepository jobRepository,
            PlatformTransactionManager txManager,
            FlatFileItemReader<CsvRow> reader,
            ItemProcessor<CsvRow, RawTransaction> processor,
            RepositoryItemWriter<RawTransaction> writer) {
        return new StepBuilder("ingestStatementStep", jobRepository)
                .<CsvRow, RawTransaction>chunk(50, txManager)
                .reader(reader)
                .processor(processor)
                .writer(writer)
                .build();
    }

    @Bean
    public Job statementIngestionJob(JobRepository jobRepository, Step ingestStatementStep) {
        return new JobBuilder("statementIngestionJob", jobRepository)
                .start(ingestStatementStep)
                .build();
    }
}
