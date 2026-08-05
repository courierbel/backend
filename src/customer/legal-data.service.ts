import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CustomerLegalDataAlreadyExistsError,
  CustomerLegalDataNotFoundError,
  CustomerProfileRequiredError,
} from './customer.errors';
import { CreateLegalDataDto } from './dto/create-legal-data.dto';
import { UpdateLegalDataDto } from './dto/update-legal-data.dto';

@Injectable()
export class LegalDataService {
  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: number | undefined, data: CreateLegalDataDto) {
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    try {
      return await this.prisma.customerLegalData.create({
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
        throw new CustomerLegalDataAlreadyExistsError(customerId);
      }

      throw error;
    }
  }

  async update(customerId: number | undefined, data: UpdateLegalDataDto) {
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    try {
      return await this.prisma.customerLegalData.update({
        where: { customerId },
        data,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new CustomerLegalDataNotFoundError(customerId);
      }

      throw error;
    }
  }
}
