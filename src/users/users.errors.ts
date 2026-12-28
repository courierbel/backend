import { DomainError } from '../common/errors/domain.error';

export class UserAlreadyExistsError extends DomainError {
  constructor(phone: string) {
    super(`User with phone ${phone} already exists`);
  }
}

export class UserNotFoundError extends DomainError {
  constructor(identifier?: string | number) {
    super(
      identifier === undefined
        ? 'User not found'
        : `User not found: ${identifier}`,
    );
  }
}

export class CourierProfileRequiredError extends DomainError {
  constructor() {
    super('Courier profile is required');
  }
}
