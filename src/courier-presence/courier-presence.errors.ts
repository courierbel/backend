import { DomainError } from '../common/errors/domain.error';

export class CourierNotFoundError extends DomainError {
  constructor(courierId?: number) {
    super(
      courierId === undefined
        ? 'Courier not found'
        : `Courier not found: ${courierId}`,
    );
  }
}

export class CourierProfileRequiredError extends DomainError {
  constructor() {
    super('Courier profile is required');
  }
}

export class CourierPresenceNotFoundError extends DomainError {
  constructor(courierId: number) {
    super(`Courier presence not found for courier: ${courierId}`);
  }
}
