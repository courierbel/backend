import { Injectable, UnauthorizedException } from '@nestjs/common';
import {
  AuthPipelineContext,
  AuthPipelineResult,
  AuthPipelineStep,
} from '../auth-pipeline.types';

@Injectable()
export class ExtractTokenStep implements AuthPipelineStep {
  readonly name = 'extract-token';

  run(ctx: AuthPipelineContext): AuthPipelineResult {
    const authorization = ctx.request.headers.authorization;
    if (!authorization) {
      throw new UnauthorizedException('Access token is missing');
    }

    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('Access token is missing');
    }

    ctx.token = token;
    return 'continue';
  }
}
