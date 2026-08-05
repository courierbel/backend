import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import { CreateRouteDto } from './dto/create-route.dto';
import {
  CustomerProfileRequiredError,
  RouteAlreadyExistsError,
} from './routes.errors';
import { RoutesService } from './routes.service';

@Controller('routes')
export class RoutesController {
  constructor(private readonly routesService: RoutesService) {}

  @Roles(Role.CUSTOMER)
  @Post()
  async create(
    @Body() createRouteDto: CreateRouteDto,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.routesService.create(createRouteDto, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CustomerProfileRequiredError) {
      throw new ForbiddenException('Профиль клиента не найден');
    }

    if (error instanceof RouteAlreadyExistsError) {
      throw new ConflictException('У клиента уже есть маршрут');
    }

    throw error;
  }
}
