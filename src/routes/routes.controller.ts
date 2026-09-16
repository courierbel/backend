import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import { CreateRouteDto } from './dto/create-route.dto';
import {
  CustomerProfileRequiredError,
  RouteAlreadyExistsError,
  RouteZonesNotInitializedError,
} from './routes.errors';
import { RoutesService } from './routes.service';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';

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

  @Roles(Role.ADMIN)
  @Get('all')
  getAllForAdmin(
    @Query() query: SearchRoutesQueryDto,
  ) {
    return this.routesService.getAllForAdmin(query);
  }

  @Roles(Role.ADMIN)
  @Get('all/:id')
  getForAdmin(@Param('id') id: string) {
    return this.routesService.getForAdmin(id);
  }

  @Roles(Role.CUSTOMER)
  @Get()
  async getAllForCustomer(
    @CurrentUser() user: PublicUser,
    @Query() query: SearchRoutesQueryDto,
  ) {
    return await this.routesService.getAllForCustomer(user.customer!.id, query);
  }

  @Roles(Role.CUSTOMER)
  @Get(':id')
  async getForCustomer(@CurrentUser() user: PublicUser, @Param('id') id: string) {
    return await this.routesService.getForCustomer(user.customer!.id, id);
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CustomerProfileRequiredError) {
      throw new ForbiddenException('Профиль клиента не найден');
    }

    if (error instanceof RouteAlreadyExistsError) {
      throw new ConflictException('У клиента уже есть маршрут');
    }

    if (error instanceof RouteZonesNotInitializedError) {
      throw new NotFoundException('Зоны маршрута не инициализированы');
    }

    throw error;
  }
}
