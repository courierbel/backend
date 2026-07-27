import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AppConfig } from '../../../../config/app-config.schema';
import { JwtAccessPayload } from '../../../types';
import {
  AuthPipelineContext,
  AuthPipelineResult,
  AuthPipelineStep,
} from '../auth-pipeline.types';

@Injectable()
export class VerifyJwtStep implements AuthPipelineStep {
  readonly name = 'verify-jwt';

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async run(ctx: AuthPipelineContext): Promise<AuthPipelineResult> {
    if (!ctx.token) {
      throw new UnauthorizedException('Access token is missing');
    }

    try {
      ctx.payload = await this.jwtService.verifyAsync<JwtAccessPayload>(
        ctx.token,
        {
          secret: this.configService.get('JWT_SECRET', { infer: true }),
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    return 'continue';
  }
}
