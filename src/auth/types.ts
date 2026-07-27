import { Request } from 'express';
import { PublicUser } from '../users/users.service';

export type AuthRequest = Request & {
  user: PublicUser;
};

export type JwtAccessPayload = {
  sub: number;
  phone: string;
};
