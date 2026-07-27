import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { AuthRequest } from '../types';
import { AuthPipeline } from './pipeline/auth-pipeline';
import { AuthPipelineContext } from './pipeline/auth-pipeline.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly authPipeline: AuthPipeline) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();

    return this.authPipeline.run(new AuthPipelineContext(context, request));
  }
}
