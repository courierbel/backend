import { ExecutionContext } from '@nestjs/common';
import { AuthRequest, JwtAccessPayload } from '../../types';

export type AuthPipelineResult = 'continue' | 'allow';

export interface AuthPipelineStep {
  readonly name: string;
  run(
    ctx: AuthPipelineContext,
  ): AuthPipelineResult | Promise<AuthPipelineResult>;
}

export class AuthPipelineContext {
  token?: string;
  payload?: JwtAccessPayload;

  constructor(
    readonly executionContext: ExecutionContext,
    readonly request: AuthRequest,
  ) {}
}
