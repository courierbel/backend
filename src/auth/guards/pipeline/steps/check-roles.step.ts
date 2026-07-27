import { ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../../../generated/prisma/client';
import { ROLES_KEY } from '../../../decorators/roles.decorator';
import {
  AuthPipelineContext,
  AuthPipelineResult,
  AuthPipelineStep,
} from '../auth-pipeline.types';

@Injectable()
export class CheckRolesStep implements AuthPipelineStep {
  readonly name = 'check-roles';

  constructor(private readonly reflector: Reflector) {}

  run(ctx: AuthPipelineContext): AuthPipelineResult {
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.executionContext.getHandler(),
      ctx.executionContext.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return 'continue';
    }

    if (!requiredRoles.includes(ctx.request.user.role)) {
      throw new ForbiddenException('У вас нет доступа к этому ресурсу');
    }

    return 'continue';
  }
}
