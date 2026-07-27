import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UsersService } from '../../../../users/users.service';
import {
  AuthPipelineContext,
  AuthPipelineResult,
  AuthPipelineStep,
} from '../auth-pipeline.types';

@Injectable()
export class LoadUserStep implements AuthPipelineStep {
  readonly name = 'load-user';

  constructor(private readonly usersService: UsersService) {}

  async run(ctx: AuthPipelineContext): Promise<AuthPipelineResult> {
    if (!ctx.payload) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    try {
      ctx.request.user = await this.usersService.findByIdOrThrow(
        ctx.payload.sub,
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    return 'continue';
  }
}
