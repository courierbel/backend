import { Injectable } from '@nestjs/common';
import {
  Prisma,
  Role,
  Transaction,
  TransactionType,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  FreezeTransactionNotFoundError,
  InsufficientBalanceError,
  TransactionNotFreezeError,
  TransactionUserNotFoundError,
} from './transactions.errors';

export type ApplyTransactionInput = {
  type: TransactionType;
  /** Абсолютная сумма в копейках (всегда > 0). Знак задаётся типом. */
  amount: number;
  description: string;
};

export type ListTransactionsParams = {
  page: number;
  limit: number;
  type?: TransactionType;
  searchStr?: string;
  createdFrom?: Date;
  createdTo?: Date;
  userId?: number;
};

export type TransactionUserSummary = {
  id: number;
  phone: string;
  role: Role;
  customer: { title: string | null } | null;
  courier: { title: string | null } | null;
};

export type TransactionWithUser = Transaction & {
  user: TransactionUserSummary;
};

export type PaginatedTransactions = {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type PaginatedTransactionsWithUser = {
  items: TransactionWithUser[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

const TRANSACTION_USER_SELECT = {
  id: true,
  phone: true,
  role: true,
  customer: { select: { title: true } },
  courier: { select: { title: true } },
} as const;

const CREDIT_TYPES = new Set<TransactionType>([
  TransactionType.DEPOSIT,
  TransactionType.REWARD,
]);

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async apply(
    userId: number,
    input: ApplyTransactionInput,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Transaction> {
    const amount = this.requirePositiveAmount(input.amount);
    const description = input.description.trim();
    const delta = this.deltaForType(input.type, amount);

    return this.withDb(db, async (tx) => {
      const user = await this.lockUser(tx, userId);
      const balanceBefore = user.balance;
      const balanceAfter = balanceBefore + delta;

      if (balanceAfter < 0) {
        throw new InsufficientBalanceError(userId, balanceBefore, amount);
      }

      await tx.user.update({
        where: { id: userId },
        data: { balance: balanceAfter },
      });

      return tx.transaction.create({
        data: {
          userId,
          type: input.type,
          amount,
          balanceBefore,
          balanceAfter,
          description,
        },
      });
    });
  }

  /**
   * Отмена заморозки: сумма возвращается на баланс, запись FREEZE удаляется.
   * Связанный `Route.paymentTransactionId` обнуляется через onDelete: SetNull.
   */
  async releaseFreeze(
    transactionId: number,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await this.withDb(db, async (tx) => {
      const freeze = await this.requireFreeze(tx, transactionId);
      const user = await this.lockUser(tx, freeze.userId);
      const balanceAfter = user.balance + freeze.amount;

      await tx.user.update({
        where: { id: freeze.userId },
        data: { balance: balanceAfter },
      });

      await tx.transaction.delete({ where: { id: freeze.id } });
    });
  }

  /**
   * Обновляет сумму FREEZE и синхронизирует баланс:
   * увеличение цены дополнительно списывает, уменьшение — возвращает разницу.
   */
  async adjustFreeze(
    transactionId: number,
    newAmount: number,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Transaction> {
    const amount = this.requirePositiveAmount(newAmount);

    return this.withDb(db, async (tx) => {
      const freeze = await this.requireFreeze(tx, transactionId);

      if (freeze.amount === amount) {
        const { paidRoute: _paidRoute, ...current } = freeze;
        return current;
      }

      const user = await this.lockUser(tx, freeze.userId);
      const balanceDelta = freeze.amount - amount;
      const balanceBefore = user.balance;
      const balanceAfter = balanceBefore + balanceDelta;

      if (balanceAfter < 0) {
        throw new InsufficientBalanceError(
          freeze.userId,
          balanceBefore,
          amount - freeze.amount,
        );
      }

      await tx.user.update({
        where: { id: freeze.userId },
        data: { balance: balanceAfter },
      });

      return tx.transaction.update({
        where: { id: freeze.id },
        data: {
          amount,
          balanceBefore,
          balanceAfter,
        },
      });
    });
  }

  /**
   * Перевод FREEZE → PAYMENT: запись заморозки удаляется, создаётся PAYMENT
   * на ту же сумму без повторного списания с баланса.
   * Если фриз был привязан к маршруту — привязка переносится на новую оплату.
   */
  async captureFreeze(
    transactionId: number,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<Transaction> {
    return this.withDb(db, async (tx) => {
      const freeze = await this.requireFreeze(tx, transactionId);
      const user = await this.lockUser(tx, freeze.userId);
      const balance = user.balance;
      const routeId = freeze.paidRoute?.id ?? null;

      await tx.transaction.delete({ where: { id: freeze.id } });

      const payment = await tx.transaction.create({
        data: {
          userId: freeze.userId,
          type: TransactionType.PAYMENT,
          amount: freeze.amount,
          balanceBefore: balance,
          balanceAfter: balance,
          description: freeze.description,
        },
      });

      if (routeId != null) {
        await tx.route.update({
          where: { id: routeId },
          data: { paymentTransactionId: payment.id },
        });
      }

      return payment;
    });
  }

  deposit(
    userId: number,
    amount: number,
    description: string,
  ): Promise<Transaction> {
    return this.apply(userId, {
      type: TransactionType.DEPOSIT,
      amount,
      description,
    });
  }

  payment(
    userId: number,
    amount: number,
    description: string,
  ): Promise<Transaction> {
    return this.apply(userId, {
      type: TransactionType.PAYMENT,
      amount,
      description,
    });
  }

  freeze(
    userId: number,
    amount: number,
    description: string,
  ): Promise<Transaction> {
    return this.apply(userId, {
      type: TransactionType.FREEZE,
      amount,
      description,
    });
  }

  withdrawal(
    userId: number,
    amount: number,
    description: string,
  ): Promise<Transaction> {
    return this.apply(userId, {
      type: TransactionType.WITHDRAWAL,
      amount,
      description,
    });
  }

  penalty(
    userId: number,
    amount: number,
    description: string,
  ): Promise<Transaction> {
    return this.apply(userId, {
      type: TransactionType.PENALTY,
      amount,
      description,
    });
  }

  async listByUserId(
    userId: number,
    params: ListTransactionsParams,
  ): Promise<PaginatedTransactions> {
    await this.ensureUserExists(userId);

    const { page, limit } = params;
    const skip = (page - 1) * limit;
    const where = this.buildListWhere({ ...params, userId });

    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async listAll(
    params: ListTransactionsParams,
  ): Promise<PaginatedTransactionsWithUser> {
    const { page, limit } = params;
    const skip = (page - 1) * limit;
    const where = this.buildListWhere(params, { searchUserFields: true });

    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: { user: { select: TRANSACTION_USER_SELECT } },
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  private buildListWhere(
    params: ListTransactionsParams,
    options: { searchUserFields?: boolean } = {},
  ): Prisma.TransactionWhereInput {
    const and: Prisma.TransactionWhereInput[] = [];

    if (params.userId !== undefined) {
      and.push({ userId: params.userId });
    }

    if (params.type) {
      and.push({ type: params.type });
    }

    const createdAt = this.buildInclusiveDateRange(
      params.createdFrom,
      params.createdTo,
    );
    if (createdAt) {
      and.push({ createdAt });
    }

    if (params.searchStr) {
      and.push(
        this.buildSearchStrWhere(params.searchStr, options.searchUserFields === true),
      );
    }

    if (and.length === 0) {
      return {};
    }

    if (and.length === 1) {
      return and[0];
    }

    return { AND: and };
  }

  private buildSearchStrWhere(
    searchStr: string,
    searchUserFields: boolean,
  ): Prisma.TransactionWhereInput {
    const idMatch = /^#(\d+)$/.exec(searchStr);
    if (idMatch) {
      return { id: Number(idMatch[1]) };
    }

    const contains: Prisma.StringFilter = {
      contains: searchStr,
      mode: 'insensitive',
    };

    const or: Prisma.TransactionWhereInput[] = [{ description: contains }];

    if (searchUserFields) {
      or.push(
        { user: { phone: contains } },
        { user: { customer: { title: contains } } },
        { user: { courier: { title: contains } } },
      );
    }

    return { OR: or };
  }

  private buildInclusiveDateRange(
    from?: Date,
    to?: Date,
  ): Prisma.DateTimeFilter | undefined {
    if (from === undefined && to === undefined) {
      return undefined;
    }

    return {
      ...(from !== undefined ? { gte: this.toStartOfDay(from) } : {}),
      ...(to !== undefined ? { lte: this.toEndOfDay(to) } : {}),
    };
  }

  private toEndOfDay(date: Date): Date {
    const end = new Date(date);
    end.setHours(23, 59, 59, 999);
    return end;
  }

  private toStartOfDay(date: Date): Date {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    return start;
  }

  private async withDb<T>(
    db: Prisma.TransactionClient,
    run: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    if (db === this.prisma) {
      return this.prisma.$transaction((tx) => run(tx));
    }

    return run(db);
  }

  private async requireFreeze(
    tx: Prisma.TransactionClient,
    transactionId: number,
  ): Promise<Transaction & { paidRoute: { id: number } | null }> {
    const freeze = await tx.transaction.findUnique({
      where: { id: transactionId },
      include: { paidRoute: { select: { id: true } } },
    });

    if (!freeze) {
      throw new FreezeTransactionNotFoundError(transactionId);
    }

    if (freeze.type !== TransactionType.FREEZE) {
      throw new TransactionNotFreezeError(transactionId);
    }

    return freeze;
  }

  private deltaForType(type: TransactionType, amount: number): number {
    return CREDIT_TYPES.has(type) ? amount : -amount;
  }

  private requirePositiveAmount(amount: number): number {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error(`Transaction amount must be a positive integer: ${amount}`);
    }

    return amount;
  }

  private async ensureUserExists(userId: number): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new TransactionUserNotFoundError(userId);
    }
  }

  private async lockUser(
    tx: Prisma.TransactionClient,
    userId: number,
  ): Promise<{ id: number; balance: number }> {
    const rows = await tx.$queryRaw<Array<{ id: number; balance: number }>>`
      SELECT id, balance
      FROM users
      WHERE id = ${userId}
      FOR UPDATE
    `;

    const user = rows[0];
    if (!user) {
      throw new TransactionUserNotFoundError(userId);
    }

    return user;
  }
}
