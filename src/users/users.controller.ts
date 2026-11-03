import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Role } from '../generated/prisma/client';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UserNotFoundError } from './users.errors';
import type { PublicUser } from './users.service';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  getMe(@CurrentUser() user: PublicUser) {
    return user;
  }

  @Roles(Role.ADMIN)
  @Get('couriers')
  listCouriers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listCouriers(query);
  }

  @Roles(Role.ADMIN)
  @Get('couriers/:userId')
  async getCourier(@Param('userId', ParseIntPipe) userId: number) {
    try {
      return await this.usersService.getCourierByUserId(userId);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Get('customers')
  listCustomers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listCustomers(query);
  }

  @Roles(Role.ADMIN)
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

    throw error;
  }
}
