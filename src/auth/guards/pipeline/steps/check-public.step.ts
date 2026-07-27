import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../../decorators/public.decorator';
import {
  AuthPipelineContext,
  AuthPipelineResult,
  AuthPipelineStep,
} from '../auth-pipeline.types';

@Injectable()
export class CheckPublicStep implements AuthPipelineStep {
  readonly name = 'check-public';

  constructor(private readonly reflector: Reflector) {}

  run(ctx: AuthPipelineContext): AuthPipelineResult {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.executionContext.getHandler(),
      ctx.executionContext.getClass(),
    ]);

    return isPublic ? 'allow' : 'continue';
  }
}
