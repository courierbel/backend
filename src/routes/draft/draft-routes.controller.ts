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
} from '@nestjs/common';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { Role } from '../../generated/prisma/client';
import { InsufficientBalanceError } from '../../transactions/transactions.errors';
import type { PublicUser } from '../../users/users.service';
import {
  CustomerProfileRequiredError,
  DraftCannotDeleteLastPickupError,
  DraftCannotDeleteVisitedWaypointError,
  DraftDeliveryWaypointRequiredError,
  DraftNotReadyToPublishError,
  DraftNothingToUndoError,
  DraftPickupAlreadyExistsError,
  DraftPickupRequiredError,
  DraftRouteAlreadyPublishedError,
  DraftRouteCompletedError,
  DraftRouteHasCourierError,
  DraftRouteNotFoundError,
  DraftRouteNotPublishedError,
  DraftWaypointNotFoundError,
  RouteCustomerNotFoundError,
  RouteDistanceWaypointsRequiredError,
  RouteZonesNotInitializedError,
} from '../routes.errors';
import { DraftRoutesService } from './draft-routes.service';
import {
  CreateDraftDeliveryWaypointDto,
  CreateDraftPickupWaypointDto,
  UpdateDraftDeliveryItemsDto,
  UpdateDraftWaypointDto,
} from './dto/draft-route.dto';

@Controller('routes/draft')
export class DraftRoutesController {
  constructor(private readonly draftRoutesService: DraftRoutesService) {}

  @Roles(Role.CUSTOMER)
  @Post()
  async createDraft(@CurrentUser() user: PublicUser) {
    try {
      return await this.draftRoutesService.createDraft(user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Get(':routeId')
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Post(':routeId/pickup')
  async addPickup(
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Post(':routeId/delivery')
  async addDelivery(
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Patch(':routeId/waypoints/:waypointId')
  async updateWaypoint(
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Patch(':routeId/waypoints/:waypointId/items')
  async updateDeliveryItems(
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Delete(':routeId/waypoints/:waypointId')
  async deleteWaypoint(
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

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Post(':routeId/publish')
  async publish(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.publish(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER, Role.ADMIN)
  @Post(':routeId/unpublish')
  async unpublish(
    @Param('routeId', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.draftRoutesService.unpublish(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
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

    if (error instanceof DraftRouteHasCourierError) {
      throw new ConflictException(
        'Нельзя редактировать маршрут: уже назначен курьер',
      );
    }

    if (error instanceof DraftRouteCompletedError) {
      throw new ConflictException(
        'Нельзя редактировать маршрут: доставка уже завершена',
      );
    }

    if (error instanceof DraftCannotDeleteVisitedWaypointError) {
      throw new ConflictException(
        'Нельзя удалить точку, которую курьер уже посетил',
      );
    }

    if (error instanceof DraftRouteNotPublishedError) {
      throw new ConflictException('Маршрут ещё не опубликован');
    }

    if (error instanceof DraftPickupRequiredError) {
      throw new BadRequestException('Сначала нужно добавить PICKUP-точку');
    }

    if (error instanceof DraftPickupAlreadyExistsError) {
      throw new BadRequestException('На черновике уже есть PICKUP-точка');
    }

    if (error instanceof DraftNotReadyToPublishError) {
      throw new BadRequestException(
        'Для публикации нужны PICKUP, DELIVERY и рассчитанные ноги',
      );
    }

    if (error instanceof DraftCannotDeleteLastPickupError) {
      throw new BadRequestException(
        'Нельзя удалить PICKUP, пока есть DELIVERY',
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

    if (error instanceof RouteCustomerNotFoundError) {
      throw new NotFoundException('Заказчик не найден');
    }

    if (error instanceof InsufficientBalanceError) {
      throw new BadRequestException('Недостаточно средств');
    }

    throw error;
  }
}
