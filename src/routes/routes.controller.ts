import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import { DraftRoutesService } from './draft/draft-routes.service';
import {
  CreateDraftDeliveryWaypointDto,
  CreateDraftPickupWaypointDto,
  UpdateDraftDeliveryItemsDto,
  UpdateDraftWaypointDto,
} from './draft/dto/draft-route.dto';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';
import {
  CustomerProfileRequiredError,
  DraftCannotDeleteLastPickupError,
  DraftDeliveryWaypointRequiredError,
  DraftNotReadyToPublishError,
  DraftNothingToUndoError,
  DraftPickupRequiredError,
  DraftRouteAlreadyPublishedError,
  DraftRouteNotFoundError,
  DraftRouteNotPublishedError,
  DraftWaypointNotFoundError,
  RouteDistanceWaypointsRequiredError,
  RouteZonesNotInitializedError,
} from './routes.errors';
import { RoutesService } from './routes.service';

@Controller('routes')
export class RoutesController {
  constructor(
    private readonly routesService: RoutesService,
    private readonly draftRoutesService: DraftRoutesService,
  ) {}

  @Roles(Role.CUSTOMER)
  @Post('draft')
  async createDraft(@CurrentUser() user: PublicUser) {
    try {
      return await this.draftRoutesService.createDraft(user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Get('draft/:routeId')
  async getDraft(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.getDraft(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('draft/:routeId/pickup')
  async addDraftPickup(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Body() dto: CreateDraftPickupWaypointDto,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.addPickup(routeId, user, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('draft/:routeId/delivery')
  async addDraftDelivery(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Body() dto: CreateDraftDeliveryWaypointDto,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.addDelivery(routeId, user, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('draft/:routeId/undo-delivery')
  async undoLastDraftDelivery(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.undoLastDelivery(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Patch('draft/:routeId/waypoints/:waypointId')
  async updateDraftWaypoint(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Param('waypointId', ParseIntPipe) waypointId: number,
    @Body() dto: UpdateDraftWaypointDto,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.updateWaypoint(
        routeId,
        waypointId,
        user,
        dto,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Patch('draft/:routeId/waypoints/:waypointId/items')
  async updateDraftDeliveryItems(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Param('waypointId', ParseIntPipe) waypointId: number,
    @Body() dto: UpdateDraftDeliveryItemsDto,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.updateDeliveryItems(
        routeId,
        waypointId,
        user,
        dto,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Delete('draft/:routeId/waypoints/:waypointId')
  async deleteDraftWaypoint(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Param('waypointId', ParseIntPipe) waypointId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.deleteWaypoint(
        routeId,
        waypointId,
        user,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('draft/:routeId/publish')
  async publishDraft(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.publish(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('draft/:routeId/unpublish')
  async unpublishDraft(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.unpublish(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get('all')
  getAllForAdmin(@Query() query: SearchRoutesQueryDto) {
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
  async getForCustomer(
    @CurrentUser() user: PublicUser,
    @Param('id') id: string,
  ) {
    return await this.routesService.getForCustomer(user.customer!.id, id);
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CustomerProfileRequiredError) {
      throw new ForbiddenException('Профиль клиента не найден');
    }

    if (error instanceof RouteZonesNotInitializedError) {
      throw new NotFoundException('Зоны маршрута не инициализированы');
    }

    if (error instanceof RouteDistanceWaypointsRequiredError) {
      throw new BadRequestException(
        'Нужна хотя бы одна точка PICKUP и одна DELIVERY',
      );
    }

    if (error instanceof DraftRouteNotFoundError) {
      throw new NotFoundException('Черновик маршрута не найден');
    }

    if (error instanceof DraftWaypointNotFoundError) {
      throw new NotFoundException('Вейпоинт черновика не найден');
    }

    if (error instanceof DraftRouteAlreadyPublishedError) {
      throw new ConflictException('Маршрут уже опубликован');
    }

    if (error instanceof DraftRouteNotPublishedError) {
      throw new ConflictException('Маршрут ещё не опубликован');
    }

    if (error instanceof DraftPickupRequiredError) {
      throw new BadRequestException('Сначала нужно добавить PICKUP-точку');
    }

    if (error instanceof DraftNotReadyToPublishError) {
      throw new BadRequestException(
        'Для публикации нужны PICKUP, DELIVERY и рассчитанные ноги',
      );
    }

    if (error instanceof DraftCannotDeleteLastPickupError) {
      throw new BadRequestException(
        'Нельзя удалить последний PICKUP, пока есть DELIVERY',
      );
    }

    if (error instanceof DraftNothingToUndoError) {
      throw new BadRequestException('Нет DELIVERY для отмены');
    }

    if (error instanceof DraftDeliveryWaypointRequiredError) {
      throw new BadRequestException(
        'Редактирование items доступно только для DELIVERY',
      );
    }

    throw error;
  }
}
