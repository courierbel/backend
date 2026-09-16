import { Controller, Get, Query } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Role } from '../generated/prisma/client';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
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
  @Get('customers')
  listCustomers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listCustomers(query);
  }
}
