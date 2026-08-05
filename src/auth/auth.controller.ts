import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { UserAlreadyExistsError } from '../users/users.errors';
import { InvalidCredentialsError } from './auth.errors';
import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto) {
    try {
      await this.authService.register(dto);
      return { message: 'Пользователь создан' };
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto) {
    try {
      return await this.authService.login(dto);
    } catch (error) {
      this.rethrowAsHttp(error);
    }
  }

  private rethrowAsHttp(error: unknown): never {
    if (error instanceof UserAlreadyExistsError) {
      throw new ConflictException(
        'Пользователь с таким номером телефона уже существует',
      );
    }

    if (error instanceof InvalidCredentialsError) {
      throw new UnauthorizedException('Неправильный логин или пароль');
    }

    if (error instanceof HttpException) {
      throw error;
    }

    throw new InternalServerErrorException('Произошла непредвиденная ошибка');
  }
}
