import { DomainError } from '../common/errors/domain.error';

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super('Invalid phone or password');
  }
}
