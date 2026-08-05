import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { PublicUser } from '../users/users.service';
import { CreateRouteDto } from './dto/create-route.dto';
import {
  CustomerProfileRequiredError,
  RouteAlreadyExistsError,
} from './routes.errors';

const routeInclude = {
  waypoints: {
    include: {
      deliveries: {
        include: {
          delivery: {
            include: {
              items: true,
            },
          },
        },
      },
    },
  },
} as const satisfies Prisma.RouteInclude;

@Injectable()
export class RoutesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: CreateRouteDto, user: PublicUser) {
    const customerId = user.customer?.id;
    if (customerId === undefined) {
      throw new CustomerProfileRequiredError();
    }

    try {
      return await this.prisma.route.create({
        data: {
          customer: {
            connect: { id: customerId },
          },
          waypoints: {
            create: data.waypoints.map((waypoint) => ({
              address: waypoint.address,
              latitude: waypoint.latitude,
              longitude: waypoint.longitude,
              entrance: waypoint.entrance,
              floor: waypoint.floor,
              apartment: waypoint.apartment,
              waypointType: waypoint.waypointType,
              arrivalStart: waypoint.arrivalStart,
              arrivalEnd: waypoint.arrivalEnd,
              comment: waypoint.comment,
              deliveries: {
                create: waypoint.deliveries.map((delivery) => ({
                  delivery: {
                    create: {
                      items: {
                        create: delivery.items.map((item) => ({
                          title: item.title,
                          price: item.price,
                          quantity: item.quantity,
                          isPrepared: item.isPrepared,
                          isReturned: item.isReturned,
                        })),
                      },
                    },
                  },
                })),
              },
            })),
          },
        },
        include: routeInclude,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new RouteAlreadyExistsError(customerId);
      }

      throw error;
    }
  }
}
