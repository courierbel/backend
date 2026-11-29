import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CustomerProfileRequiredError,
  CustomerSenderDataNotFoundError,
} from './customer.errors';
import { CreateSenderDataDto } from './dto/create-sender-data.dto';
import { UpdateSenderDataDto } from './dto/update-sender-data.dto';

@Injectable()
export class SenderDataService {
  constructor(private readonly prisma: PrismaService) {}

  async list(customerId: number | undefined) {
    const id = this.requireCustomerId(customerId);

    return this.prisma.customerSenderData.findMany({
      where: { customerId: id },
      orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
    });
  }

  async create(customerId: number | undefined, data: CreateSenderDataDto) {
    const id = this.requireCustomerId(customerId);
    const { isDefault = false, ...fields } = data;

    return this.prisma.$transaction(async (tx) => {
      if (isDefault) {
        await this.clearDefault(tx, id);
      }

      return tx.customerSenderData.create({
        data: {
          customerId: id,
          isDefault,
          ...fields,
        },
      });
    });
  }

  async update(
    customerId: number | undefined,
    senderDataId: number,
    data: UpdateSenderDataDto,
  ) {
    const id = this.requireCustomerId(customerId);
    await this.ensureOwned(id, senderDataId);

    const { isDefault, ...fields } = data;

    return this.prisma.$transaction(async (tx) => {
      if (isDefault === true) {
        await this.clearDefault(tx, id, senderDataId);
      }

      return tx.customerSenderData.update({
        where: { id: senderDataId },
        data: {
          ...fields,
          ...(isDefault !== undefined ? { isDefault } : {}),
        },
      });
    });
  }

  async delete(customerId: number | undefined, senderDataId: number) {
    const id = this.requireCustomerId(customerId);
    await this.ensureOwned(id, senderDataId);

    await this.prisma.customerSenderData.delete({
      where: { id: senderDataId },
    });
  }

  private requireCustomerId(customerId: number | undefined): number {
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }
    return customerId;
  }

  private async ensureOwned(
    customerId: number,
    senderDataId: number,
  ): Promise<void> {
    const row = await this.prisma.customerSenderData.findFirst({
      where: { id: senderDataId, customerId },
      select: { id: true },
    });

    if (!row) {
      throw new CustomerSenderDataNotFoundError(senderDataId);
    }
  }

  private async clearDefault(
    tx: Prisma.TransactionClient,
    customerId: number,
    exceptId?: number,
  ): Promise<void> {
    await tx.customerSenderData.updateMany({
      where: {
        customerId,
        isDefault: true,
        ...(exceptId !== undefined ? { id: { not: exceptId } } : {}),
      },
      data: { isDefault: false },
    });
  }
}
