import { Injectable } from '@nestjs/common';
import {
  Courier,
  CourierCompensationType,
  CourierPresence,
  CourierShift,
  CourierShiftStatus,
  Customer,
  CustomerLegalData,
  CustomerSenderData,
  Prisma,
  Role,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CourierProfileRequiredError,
  UserAlreadyExistsError,
  UserNotFoundError,
} from './users.errors';

export type PublicUser = {
  id: number;
  phone: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  balance: number;
  courier?: PublicCourier | null;
  customer?: PublicCustomer | null;
};

export type PublicCourierShift = Omit<CourierShift, 'courierId'>;

export type PublicCourier = Omit<Courier, 'userId'> & {
  courierPresence: Omit<CourierPresence, 'courierId'> | null;
  /** Последняя смена по `startAt` (может быть открытой: `endAt === null`). */
  lastShift: PublicCourierShift | null;
  /** Id назначенных published-маршрутов, где ещё не все waypoints посещены. */
  inProgressRouteIds: number[];
};

export type PublicCustomer = Omit<Customer, 'userId'> & {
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

const courierShiftSelect = {
  id: true,
  startAt: true,
  endAt: true,
} as const satisfies Prisma.CourierShiftSelect;

const publicUserSelect = {
  id: true,
  phone: true,
  role: true,
  createdAt: true,
  updatedAt: true,
  balance: true,
  courier: {
    select: {
      id: true,
      title: true,
      compensationType: true,
      courierPresence: {
        select: courierPresenceSelect,
      },
      courierShifts: {
        orderBy: { startAt: 'desc' },
        take: 1,
        select: courierShiftSelect,
      },
      routes: {
        where: {
          published: true,
          waypoints: {
            some: { actualArrivalTime: null },
          },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      },
    },
  },
  customer: {
    select: {
      id: true,
      title: true,
      legalData: true,
    },
  },
} as const satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateUserInput): Promise<PublicUser> {
    try {
      const user = await this.prisma.user.create({
        data: this.buildCreateData(data),
        select: publicUserSelect,
      });
      return this.toPublicUser(user);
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

  async getCourierByUserId(userId: number): Promise<PublicUser> {
    return this.getByUserIdAndRole(userId, Role.COURIER);
  }

  async updateCourierCompensationType(
    userId: number,
    compensationType: CourierCompensationType,
  ): Promise<PublicUser> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role: Role.COURIER },
      select: { id: true, courier: { select: { id: true } } },
    });

    if (!user) {
      throw new UserNotFoundError(userId);
    }

    if (!user.courier) {
      throw new CourierProfileRequiredError();
    }

    await this.prisma.courier.update({
      where: { id: user.courier.id },
      data: { compensationType },
    });

    return this.getCourierByUserId(userId);
  }

  async getCustomerByUserId(userId: number): Promise<PublicUser> {
    return this.getByUserIdAndRole(userId, Role.CUSTOMER);
  }

  toPublicUser(
    user: Omit<PublicUser, 'courier' | 'customer'> & {
      password?: string;
      courier?: Omit<PublicCourier, 'lastShift' | 'inProgressRouteIds'> & {
        courierShifts: PublicCourierShift[];
        routes: Array<{ id: number }>;
      } | null;
      customer?:
        | (Omit<PublicCustomer, 'senderData'>)
        | null;
    },
  ): PublicUser {
    return {
      id: user.id,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      balance: user.balance,
      ...(user.courier ? { courier: this.toPublicCourier(user.courier) } : {}),
      ...(user.customer
        ? { customer: this.toPublicCustomer(user.customer) }
        : {}),
    };
  }

  private toPublicCustomer(
    customer: Omit<PublicCustomer, 'senderData'>,
  ): PublicCustomer {
    return customer;
  }

  private toPublicCourier(
    courier: Omit<PublicCourier, 'lastShift' | 'inProgressRouteIds'> & {
      courierShifts: PublicCourierShift[];
      routes: Array<{ id: number }>;
    },
  ): PublicCourier {
    const { courierShifts, routes, ...rest } = courier;
    return {
      ...rest,
      lastShift: courierShifts[0] ?? null,
      inProgressRouteIds: routes.map((route) => route.id),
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

  private async getByUserIdAndRole(
    userId: number,
    role: Role,
  ): Promise<PublicUser> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, role },
      select: publicUserSelect,
    });

    if (!user) {
      throw new UserNotFoundError(userId);
    }

    return this.toPublicUser(user);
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
