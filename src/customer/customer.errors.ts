import { DomainError } from '../common/errors/domain.error';

export class CustomerProfileRequiredError extends DomainError {
  constructor() {
    super('Customer profile is required');
  }
}

export class CustomerSenderDataNotFoundError extends DomainError {
  constructor(senderDataId: number) {
    super(`Sender data not found: ${senderDataId}`);
  }
}

export class CustomerLegalDataAlreadyExistsError extends DomainError {
  constructor(customerId: number) {
    super(`Legal data already exists for customer: ${customerId}`);
  }
}

export class CustomerLegalDataNotFoundError extends DomainError {
  constructor(customerId: number) {
    super(`Legal data not found for customer: ${customerId}`);
  }
}
