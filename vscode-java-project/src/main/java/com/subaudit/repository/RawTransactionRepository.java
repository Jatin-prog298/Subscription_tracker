package com.subaudit.repository;

import com.subaudit.model.RawTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RawTransactionRepository extends JpaRepository<RawTransaction, Long> {
}
