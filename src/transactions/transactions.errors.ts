import { DomainError } from '../common/errors/domain.error';

export class TransactionUserNotFoundError extends DomainError {
  constructor(userId: number) {
    super(`User not found: ${userId}`);
  }
}

export class InsufficientBalanceError extends DomainError {
  constructor(userId: number, balance: number, amount: number) {
    super(
      `Insufficient balance for user ${userId}: balance=${balance}, amount=${amount}`,
    );
  }
}

export class FreezeTransactionNotFoundError extends DomainError {
  constructor(transactionId: number) {
    super(`Freeze transaction not found: ${transactionId}`);
  }
}

export class TransactionNotFreezeError extends DomainError {
  constructor(transactionId: number) {
    super(`Transaction is not a freeze: ${transactionId}`);
  }
}
