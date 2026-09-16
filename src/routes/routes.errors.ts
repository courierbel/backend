import { DomainError } from '../common/errors/domain.error';

export class CustomerProfileRequiredError extends DomainError {
  constructor() {
    super('Customer profile is required');
  }
}

export class RouteAlreadyExistsError extends DomainError {
  constructor(customerId: number) {
    super(`Route already exists for customer: ${customerId}`);
  }
}

export class RouteZonesNotInitializedError extends DomainError {
  constructor() {
    super('Route zones A and Outside are not initialized');
  }
}
