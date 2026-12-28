import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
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
import {
  CourierNotFoundError,
  CourierPresenceNotFoundError,
  CourierProfileRequiredError,
} from './courier-presence.errors';
import { CourierPresenceService } from './courier-presence.service';
import {
  hasOwnShiftsListQuery,
  ListOwnShiftsQueryDto,
} from './dto/list-own-shifts-query.dto';
import { UpdateShiftStatusDto } from './dto/update-shift-status.dto';
import { UpdateViehicleTypeDto } from './dto/update-viehicle-type.dto';

@Controller('courier-presence')
export class CourierPresenceController {
  constructor(
    private readonly courierPresenceService: CourierPresenceService,
  ) {}

  @Roles(Role.COURIER)
  @Patch('me/status')
  async updateOwnStatus(
    @CurrentUser() user: PublicUser,
    @Body() dto: UpdateShiftStatusDto,
  ) {
    try {
      return await this.courierPresenceService.updateOwnShiftStatus(
        user.courier?.id,
        dto.shiftStatus,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Patch('me/vehicle-type')
  async updateOwnVehicleType(
    @CurrentUser() user: PublicUser,
    @Body() dto: UpdateViehicleTypeDto,
  ) {
    try {
      return await this.courierPresenceService.updateOwnVehicleType(
        user.courier?.id,
        dto.vehicleType,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Patch(':courierId/status')
  async updateStatusByAdmin(
    @Param('courierId', ParseIntPipe) courierId: number,
    @Body() dto: UpdateShiftStatusDto,
  ) {
    try {
      return await this.courierPresenceService.updateShiftStatus(
        courierId,
        dto.shiftStatus,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Patch(':courierId/vehicle-type')
  async updateVehicleTypeByAdmin(
    @Param('courierId', ParseIntPipe) courierId: number,
    @Body() dto: UpdateViehicleTypeDto,
  ) {
    try {
      return await this.courierPresenceService.updateVehicleType(
        courierId,
        dto.vehicleType,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Get('me/shifts')
  async getOwnShifts(
    @CurrentUser() user: PublicUser,
    @Query() query: ListOwnShiftsQueryDto,
  ) {
    try {
      if (!hasOwnShiftsListQuery(query)) {
        return await this.courierPresenceService.getOwnShifts(user.courier?.id);
      }

      return await this.courierPresenceService.getOwnShiftsPaginated(
        user.courier?.id,
        query,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.COURIER)
  @Post('me/heartbeat')
  @HttpCode(HttpStatus.OK)
  async heartbeat(@CurrentUser() user: PublicUser) {
    try {
      await this.courierPresenceService.heartbeat(user.courier?.id);
      return { message: 'Heartbeat sent' };
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get(':courierId/shifts')
  async getShiftsByAdmin(@Param('courierId', ParseIntPipe) courierId: number) {
    try {
      return await this.courierPresenceService.getShifts(courierId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get()
  async getPresences() {
    return await this.courierPresenceService.getPresences();
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CourierProfileRequiredError) {
      throw new ForbiddenException('Профиль курьера не найден');
    }

    if (
      error instanceof CourierNotFoundError ||
      error instanceof CourierPresenceNotFoundError
    ) {
      throw new NotFoundException('Курьер или его presence не найден');
    }

    throw error;
  }
}
