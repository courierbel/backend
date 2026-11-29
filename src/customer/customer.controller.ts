import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '../generated/prisma/client';
import type { PublicUser } from '../users/users.service';
import {
  CustomerLegalDataAlreadyExistsError,
  CustomerLegalDataNotFoundError,
  CustomerProfileRequiredError,
  CustomerSenderDataNotFoundError,
} from './customer.errors';
import { CreateLegalDataDto } from './dto/create-legal-data.dto';
import { CreateSenderDataDto } from './dto/create-sender-data.dto';
import { UpdateLegalDataDto } from './dto/update-legal-data.dto';
import { UpdateSenderDataDto } from './dto/update-sender-data.dto';
import { LegalDataService } from './legal-data.service';
import { SenderDataService } from './sender-data.service';

@Controller('customer')
export class CustomerController {
  constructor(
    private readonly senderDataService: SenderDataService,
    private readonly legalDataService: LegalDataService,
  ) {}

  @Roles(Role.CUSTOMER)
  @Get('me/sender-data')
  async listSenderData(@CurrentUser() user: PublicUser) {
    try {
      return await this.senderDataService.list(user.customer?.id);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('me/sender-data')
  async createSenderData(
    @CurrentUser() user: PublicUser,
    @Body() dto: CreateSenderDataDto,
  ) {
    try {
      return await this.senderDataService.create(user.customer?.id, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Patch('me/sender-data/:id')
  async updateSenderData(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSenderDataDto,
  ) {
    try {
      return await this.senderDataService.update(user.customer?.id, id, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Delete('me/sender-data/:id')
  @HttpCode(204)
  async deleteSenderData(
    @CurrentUser() user: PublicUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    try {
      await this.senderDataService.delete(user.customer?.id, id);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Post('me/legal-data')
  async createLegalData(
    @CurrentUser() user: PublicUser,
    @Body() dto: CreateLegalDataDto,
  ) {
    try {
      return await this.legalDataService.create(user.customer?.id, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.CUSTOMER)
  @Patch('me/legal-data')
  async updateLegalData(
    @CurrentUser() user: PublicUser,
    @Body() dto: UpdateLegalDataDto,
  ) {
    try {
      return await this.legalDataService.update(user.customer?.id, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Roles(Role.ADMIN)
  @Patch(':id/legal-data')
  async updateLegalDataById(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateLegalDataDto,
  ) {
    try {
      return await this.legalDataService.update(id, dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof CustomerProfileRequiredError) {
      throw new ForbiddenException('Профиль клиента не найден');
    }

    if (error instanceof CustomerLegalDataAlreadyExistsError) {
      throw new ConflictException('Данные уже существуют');
    }

    if (
      error instanceof CustomerSenderDataNotFoundError ||
      error instanceof CustomerLegalDataNotFoundError
    ) {
      throw new NotFoundException('Данные не найдены');
    }

    throw error;
  }
}
