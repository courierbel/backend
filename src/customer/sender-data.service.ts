import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CustomerProfileRequiredError,
  CustomerSenderDataAlreadyExistsError,
  CustomerSenderDataNotFoundError,
} from './customer.errors';
import { CreateSenderDataDto } from './dto/create-sender-data.dto';
import { UpdateSenderDataDto } from './dto/update-sender-data.dto';

@Injectable()
export class SenderDataService {
  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: number | undefined, data: CreateSenderDataDto) {
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    try {
      return await this.prisma.customerSenderData.create({
        data: {
          customerId,
          ...data,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new CustomerSenderDataAlreadyExistsError(customerId);
      }

      throw error;
    }
  }

  async update(customerId: number | undefined, data: UpdateSenderDataDto) {
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    try {
      return await this.prisma.customerSenderData.update({
        where: { customerId },
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new CustomerSenderDataNotFoundError(customerId);
      }

      throw error;
    }
  }
}
