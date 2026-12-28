import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import { AssignCourierDto } from './dto/assign-courier.dto';
import { ListCompleteRoutesQueryDto } from './dto/list-complete-routes-query.dto';
import { MarkWaypointArrivalDto } from './dto/mark-waypoint-arrival.dto';
import { SearchRoutesQueryDto } from './dto/search-routes-query.dto';
import {
  CourierMustBeOnlineError,
  CourierProfileRequiredError,
  PickupRequiredBeforeArrivalError,
  PublicWaypointLinkNotFoundError,
  RouteAlreadyAssignedError,
  RouteCourierNotFoundError,
  RouteCustomerNotFoundError,
  RouteMustBePublishedError,
  RouteNotAssignedToCourierError,
  RouteNotFoundError,
  RouteWaypointNotFoundError,
} from './routes.errors';
import { RoutesService } from './routes.service';

@Controller('routes')
export class RoutesController {
  constructor(private readonly routesService: RoutesService) {}

  @Public()
  @Get('public/:token/location')
  async getCourierLocationByPublicAccessToken(@Param('token') token: string) {
    try {
      return await this.routesService.getCourierLocationByPublicAccessToken(
        token,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Public()
  @Get('public/:token')
  async getByPublicAccessToken(@Param('token') token: string) {
    try {
      return await this.routesService.getByPublicAccessToken(token);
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
  @Get('in-progress/count')
  countInProgressForAdmin() {
    return this.routesService.countInProgressForAdmin();
  }

  @Roles(Role.ADMIN)
  @Get('all/couriers/:courierId/in-progress')
  async getInProgressForCourierByAdmin(
    @Param('courierId', ParseIntPipe) courierId: number,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getInProgressForCourierByAdmin(
        courierId,
        query,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get('all/customers/:customerId/incomplete')
  async getIncompleteForCustomerByAdmin(
    @Param('customerId', ParseIntPipe) customerId: number,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getIncompleteForCustomerByAdmin(
        customerId,
        query,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get('all/customers/:customerId/complete')
  async getCompleteForCustomerByAdmin(
    @Param('customerId', ParseIntPipe) customerId: number,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getCompleteForCustomerByAdmin(
        customerId,
        query,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('all/complete')
  getAllCompleteForStaff(@Query() query: ListCompleteRoutesQueryDto) {
    return this.routesService.getAllCompleteForStaff(query);
  }

  @Roles(Role.ADMIN)
  @Get('all/:id')
  getForAdmin(@Param('id') id: string) {
    return this.routesService.getForAdmin(id);
  }

  @Roles(Role.CUSTOMER)
  @Get('incomplete')
  async getIncompleteForCustomer(
    @CurrentUser() user: PublicUser,
    @Query() query: SearchRoutesQueryDto,
  ) {
    return await this.routesService.getIncompleteForCustomer(
      user.customer!.id,
      query,
    );
  }

  @Roles(Role.CUSTOMER)
  @Get('complete')
  async getCompleteForCustomer(
    @CurrentUser() user: PublicUser,
    @Query() query: ListCompleteRoutesQueryDto,
  ) {
    const { customerId: _customerId, courierId: _courierId, ...mineQuery } =
      query;
    return await this.routesService.getCompleteForCustomer(
      user.customer!.id,
      mineQuery,
    );
  }

  @Roles(Role.COURIER)
  @Get('available')
  async getAvailableForCourier(
    @CurrentUser() user: PublicUser,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getAvailableForCourier(user, query);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Get('in-progress')
  async getInProgressForCourier(
    @CurrentUser() user: PublicUser,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getInProgressForCourier(user, query);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Get('completed')
  async getCompletedForCourier(
    @CurrentUser() user: PublicUser,
    @Query() query: SearchRoutesQueryDto,
  ) {
    try {
      return await this.routesService.getCompletedForCourier(user, query);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Get('courier/:id')
  async getForCourier(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) routeId: number,
  ) {
    try {
      return await this.routesService.getForCourier(user, routeId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Patch(':id/courier')
  async assignCourier(
    @Param('id', ParseIntPipe) routeId: number,
    @Body() dto: AssignCourierDto,
  ) {
    try {
      return await this.routesService.assignCourier(routeId, dto.courierId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Post(':id/claim')
  async claimRoute(
    @Param('id', ParseIntPipe) routeId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.routesService.claimRoute(routeId, user);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Post(':routeId/waypoints/:waypointId/arrival')
  async markWaypointArrivalByCourier(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Param('waypointId', ParseIntPipe) waypointId: number,
    @CurrentUser() user: PublicUser,
  ) {
    try {
      return await this.routesService.markWaypointArrivalByCourier(
        routeId,
        waypointId,
        user,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Patch(':routeId/waypoints/:waypointId/arrival')
  async markWaypointArrivalByAdmin(
    @Param('routeId', ParseIntPipe) routeId: number,
    @Param('waypointId', ParseIntPipe) waypointId: number,
    @Body() dto: MarkWaypointArrivalDto,
  ) {
    try {
      return await this.routesService.markWaypointArrivalByAdmin(
        routeId,
        waypointId,
        dto.actualArrivalTime,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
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
    if (error instanceof CourierProfileRequiredError) {
      throw new ForbiddenException('Профиль курьера не найден');
    }

    if (error instanceof RouteNotFoundError) {
      throw new NotFoundException('Маршрут не найден');
    }

    if (error instanceof PublicWaypointLinkNotFoundError) {
      throw new NotFoundException('Ссылка недействительна или заказ ещё не опубликован');
    }

    if (error instanceof RouteWaypointNotFoundError) {
      throw new NotFoundException('Вейпоинт не найден на маршруте');
    }

    if (error instanceof RouteCourierNotFoundError) {
      throw new NotFoundException('Курьер не найден');
    }

    if (error instanceof RouteCustomerNotFoundError) {
      throw new NotFoundException('Заказчик не найден');
    }

    if (error instanceof RouteMustBePublishedError) {
      throw new BadRequestException('Маршрут должен быть опубликован');
    }

    if (error instanceof RouteAlreadyAssignedError) {
      throw new ConflictException('Маршрут уже назначен другому курьеру');
    }

    if (error instanceof RouteNotAssignedToCourierError) {
      throw new ForbiddenException('Маршрут не назначен этому курьеру');
    }

    if (error instanceof CourierMustBeOnlineError) {
      throw new BadRequestException('Выйдите на линию, чтобы выполнить действие');
    }

    if (error instanceof PickupRequiredBeforeArrivalError) {
      throw new BadRequestException('Сначала необходимо забрать посылку');
    }

    throw error;
  }
}
