import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AppConfig } from '../config/app-config.schema';
import { PublicUser, UsersService } from '../users/users.service';
import { InvalidCredentialsError } from './auth.errors';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAccessPayload } from './types';

export type AuthTokens = {
  access: string;
};

export type LoginResponse = {
  user: PublicUser;
  tokens: AuthTokens;
};

@Injectable()
export class AuthService {
  private readonly saltRounds = 10;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<AppConfig, true>,
  ) {}

  async register(dto: RegisterDto): Promise<void> {
    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);
    await this.usersService.create({
      phone: dto.phone,
      passwordHash,
      title: dto.title,
      role: dto.role,
    });
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.usersService.findByPhone(dto.phone);

    if (!user || !(await bcrypt.compare(dto.password, user.password))) {
      throw new InvalidCredentialsError();
    }

    const tokens = await this.generateTokens(user);

    return {
      user: this.usersService.toPublicUser(user),
      tokens,
    };
  }

  private async generateTokens(user: {
    id: number;
    phone: string;
  }): Promise<AuthTokens> {
    const payload: JwtAccessPayload = {
      sub: user.id,
      phone: user.phone,
    };

    const access = await this.jwtService.signAsync(payload, {
      secret: this.configService.get('JWT_SECRET', { infer: true }),
      expiresIn: this.configService.get('JWT_EXPIRES_IN', { infer: true }),
    });

    return { access };
  }
}
