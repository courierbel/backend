import { DomainError } from '../common/errors/domain.error';

export class CustomerProfileRequiredError extends DomainError {
  constructor() {
    super('Customer profile is required');
  }
}

export class CustomerSenderDataAlreadyExistsError extends DomainError {
  constructor(customerId: number) {
    super(`Sender data already exists for customer: ${customerId}`);
  }
}

export class CustomerSenderDataNotFoundError extends DomainError {
  constructor(customerId: number) {
    super(`Sender data not found for customer: ${customerId}`);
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
