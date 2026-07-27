import { Injectable } from '@nestjs/common';
import { AuthPipelineContext, AuthPipelineStep } from './auth-pipeline.types';
import { CheckPublicStep } from './steps/check-public.step';
import { CheckRolesStep } from './steps/check-roles.step';
import { ExtractTokenStep } from './steps/extract-token.step';
import { LoadUserStep } from './steps/load-user.step';
import { VerifyJwtStep } from './steps/verify-jwt.step';

@Injectable()
export class AuthPipeline {
  private readonly steps: AuthPipelineStep[];

  constructor(
    checkPublic: CheckPublicStep,
    extractToken: ExtractTokenStep,
    verifyJwt: VerifyJwtStep,
    loadUser: LoadUserStep,
    checkRoles: CheckRolesStep,
  ) {
    this.steps = [checkPublic, extractToken, verifyJwt, loadUser, checkRoles];
  }

  async run(ctx: AuthPipelineContext): Promise<boolean> {
    for (const step of this.steps) {
      const result = await step.run(ctx);
      if (result === 'allow') {
        return true;
      }
    }

    return true;
  }
}
