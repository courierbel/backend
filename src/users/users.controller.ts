import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Role } from '../generated/prisma/client';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateCourierCompensationTypeDto } from './dto/update-courier-compensation-type.dto';
import { CourierProfileRequiredError, UserNotFoundError } from './users.errors';
import type { PublicUser } from './users.service';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@CurrentUser() user: PublicUser) {
    return user;
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('couriers')
  listCouriers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listCouriers(query);
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('couriers/:userId')
  async getCourier(@Param('userId', ParseIntPipe) userId: number) {
    try {
      return await this.usersService.getCourierByUserId(userId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Patch('couriers/:userId/compensation-type')
  async updateCourierCompensationType(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpdateCourierCompensationTypeDto,
  ) {
    try {
      return await this.usersService.updateCourierCompensationType(
        userId,
        dto.compensationType,
      );
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('customers')
  listCustomers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listCustomers(query);
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('customers/:userId')
  async getCustomer(@Param('userId', ParseIntPipe) userId: number) {
    try {
      return await this.usersService.getCustomerByUserId(userId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof UserNotFoundError) {
      throw new NotFoundException('Пользователь не найден');
    }

    if (error instanceof CourierProfileRequiredError) {
      throw new ForbiddenException('Профиль курьера не найден');
    }

    throw error;
  }
}
