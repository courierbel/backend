import { Injectable } from '@nestjs/common';
import { Prisma, Role, Courier, Customer } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UserAlreadyExistsError, UserNotFoundError } from './users.errors';

export type PublicUser = {
  id: number;
  phone: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  courier?: Courier | null;
  customer?: Customer | null;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: {
    phone: string;
    passwordHash: string;
    title: string;
    role: Role;
  }): Promise<PublicUser> {
    console.log(data);
    try {
      const user = await this.prisma.user.create({
        data: {
          phone: data.phone,
          password: data.passwordHash,
          role: data.role,
          ...(data.role === Role.CUSTOMER && {
            customer: {
              create: {
                title: data.title,
              },
            },
          }),
          ...(data.role === Role.COURIER && {
            courier: {
              create: {
                title: data.title,
              },
            },
          }),
        },
        select: {
          id: true,
          phone: true,
          role: true,
          createdAt: true,
          updatedAt: true,
          courier: true,
          customer: true,
        },
      });

      return user;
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
    });
  }

  async findByIdOrThrow(id: number): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        phone: true,
        createdAt: true,
        updatedAt: true,
        role: true,
        courier: true,
        customer: true,
      },
    });

    if (!user) {
      throw new UserNotFoundError(id);
    }

    return user;
  }

  toPublicUser(user: {
    id: number;
    phone: string;
    createdAt: Date;
    updatedAt: Date;
    role: Role;
  }): PublicUser {
    return {
      id: user.id,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
