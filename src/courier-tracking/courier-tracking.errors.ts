import { DomainError } from '../common/errors/domain.error';

export class CourierTrackingProfileRequiredError extends DomainError {
  constructor() {
    super('Courier profile is required');
  }
}

export class CourierLocationNotFoundError extends DomainError {
  constructor(courierId: number) {
    super(`No location found for courier: ${courierId}`);
  }
}
