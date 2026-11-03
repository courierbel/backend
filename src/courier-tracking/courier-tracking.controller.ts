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
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import {
  CourierLocationNotFoundError,
  CourierTrackingProfileRequiredError,
} from './courier-tracking.errors';
import { CourierTrackingService } from './courier-tracking.service';
import { ReportLocationDto } from './dto/report-location.dto';

@Controller('courier-tracking')
export class CourierTrackingController {
  constructor(private readonly trackingService: CourierTrackingService) {}

  /** COURIER: отправить текущую позицию. */
  @Roles(Role.COURIER)
  @Post('me/location')
  @HttpCode(HttpStatus.NO_CONTENT)
  reportOwnLocation(
    @CurrentUser() user: PublicUser,
    @Body() dto: ReportLocationDto,
  ): void {
    try {
      this.trackingService.reportLocation(user, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  /** ADMIN: снимок позиций. Query `courierIds` — через запятую, опционально. */
  @Roles(Role.ADMIN)
  @Get('locations')
  getLocations(@Query('courierIds') courierIdsRaw?: string) {
    const courierIds = this.parseCourierIds(courierIdsRaw);
    return this.trackingService.getLatestLocations(courierIds);
  }

  /** ADMIN: последняя позиция курьера. */
  @Roles(Role.ADMIN)
  @Get('couriers/:courierId')
  getCourierLocation(@Param('courierId', ParseIntPipe) courierId: number) {
    try {
      return this.trackingService.getLatestLocation(courierId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private parseCourierIds(raw?: string): number[] | undefined {
    if (!raw?.trim()) {
      return undefined;
    }

    return raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => Number.parseInt(part, 10))
      .filter((id) => Number.isFinite(id) && id > 0);
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CourierTrackingProfileRequiredError) {
      throw new ForbiddenException('Профиль курьера не найден');
    }

    if (error instanceof CourierLocationNotFoundError) {
      throw new NotFoundException('Позиция курьера не найдена');
    }

    throw error;
  }
}
