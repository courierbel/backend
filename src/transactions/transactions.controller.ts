import {
  BadRequestException,
  Body,
  Controller,
  Get,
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
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto';
import {
  InsufficientBalanceError,
  TransactionUserNotFoundError,
} from './transactions.errors';
import { TransactionsService } from './transactions.service';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get()
  listAll(@Query() query: ListTransactionsQueryDto) {
    return this.transactionsService.listAll(query);
  }

  @Get('me')
  listMine(
    @CurrentUser() user: PublicUser,
    @Query() query: ListTransactionsQueryDto,
  ) {
    const { userId: _userId, ...mineQuery } = query;
    return this.transactionsService.listByUserId(user.id, mineQuery);
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Get('users/:userId')
  async listByUser(
    @Param('userId', ParseIntPipe) userId: number,
    @Query() query: ListTransactionsQueryDto,
  ) {
    try {
      const { userId: _userId, ...listQuery } = query;
      return await this.transactionsService.listByUserId(userId, listQuery);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN, Role.MODERATOR)
  @Post('users/:userId')
  async createForUser(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: CreateTransactionDto,
  ) {
    try {
      return await this.transactionsService.apply(userId, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof TransactionUserNotFoundError) {
      throw new NotFoundException('Пользователь не найден');
    }

    if (error instanceof InsufficientBalanceError) {
      throw new BadRequestException('Недостаточно средств');
    }

    throw error;
  }
}
