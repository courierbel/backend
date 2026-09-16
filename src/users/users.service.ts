import { Injectable } from '@nestjs/common';
import {
  Courier,
  CourierPresence,
  CourierShiftStatus,
  Customer,
  CustomerLegalData,
  CustomerSenderData,
  Prisma,
  Role,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserAlreadyExistsError, UserNotFoundError } from './users.errors';

export type PublicUser = {
  id: number;
  phone: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  courier?: PublicCourier | null;
  customer?: PublicCustomer | null;
};

export type PublicCourier = Omit<Courier, 'userId'> & {
  courierPresence: Omit<CourierPresence, 'courierId'> | null;
};

export type PublicCustomer = Omit<Customer, 'userId'> & {
  senderData: Omit<CustomerSenderData, 'customerId'> | null;
  legalData: Omit<CustomerLegalData, 'customerId'> | null;
}

type CreateUserInput = {
  phone: string;
  passwordHash: string;
  title: string;
  role: Role;
};

export type PaginatedUsers = {
  items: PublicUser[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type ListUsersParams = {
  page: number;
  limit: number;
};

const courierPresenceSelect = {
  id: true,
  shiftStatus: true,
  vehicleType: true,
  lastSeenAt: true,
} as const satisfies Prisma.CourierPresenceSelect;

const publicUserSelect = {
  id: true,
  phone: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  courier: {
    select: {
      id: true,
      title: true,
      courierPresence: {
        select: courierPresenceSelect,
      },
    },
  },
  customer: {
    select: {
      id: true,
      title: true,
      senderData: true,
      legalData: true,
    },
  },
} as const satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateUserInput): Promise<PublicUser> {
    try {
      return await this.prisma.user.create({
        data: this.buildCreateData(data),
        select: publicUserSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new UserAlreadyExistsError(data.phone);
      }

      throw error;
    }
  }

  async findByPhone(phone: string) {
    return this.prisma.user.findUnique({
      where: { phone },
      select: {
        ...publicUserSelect,
        password: true,
      },
    });
  }

  async findByIdOrThrow(id: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });

    if (!user) {
      throw new UserNotFoundError(id);
    }

    return this.toPublicUser(user);
  }

  async listCouriers(params: ListUsersParams): Promise<PaginatedUsers> {
    return this.listUsersByRole(Role.COURIER, params);
  }

  async listCustomers(params: ListUsersParams): Promise<PaginatedUsers> {
    return this.listUsersByRole(Role.CUSTOMER, params);
  }

  toPublicUser(user: PublicUser & { password?: string }): PublicUser {
    return {
      id: user.id,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      ...(user.courier ? { courier: user.courier } : {}),
      ...(user.customer ? { customer: user.customer } : {}),
    };
  }

  private buildCreateData(data: CreateUserInput): Prisma.UserCreateInput {
    const base: Prisma.UserCreateInput = {
      phone: data.phone,
      password: data.passwordHash,
      role: data.role,
    };

    if (data.role === Role.CUSTOMER) {
      return {
        ...base,
        customer: {
          create: { title: data.title },
        },
      };
    }

    if (data.role === Role.COURIER) {
      return {
        ...base,
        courier: {
          create: {
            title: data.title,
            courierPresence: {
              create: { shiftStatus: CourierShiftStatus.OFFLINE },
            },
          },
        },
      };
    }

    return base;
  }

  private async listUsersByRole(
    role: Role,
    { page, limit }: ListUsersParams,
  ): Promise<PaginatedUsers> {
    const skip = (page - 1) * limit;
    const where = { role } satisfies Prisma.UserWhereInput;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: publicUserSelect,
        skip,
        take: limit,
        orderBy: { id: 'asc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: users.map((user) => this.toPublicUser(user)),
      total,
      page,
      limit,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }
}
