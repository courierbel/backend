import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AppConfig } from '../config/app-config.schema';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AuthPipeline } from './guards/pipeline/auth-pipeline';
import { CheckPublicStep } from './guards/pipeline/steps/check-public.step';
import { CheckRolesStep } from './guards/pipeline/steps/check-roles.step';
import { ExtractTokenStep } from './guards/pipeline/steps/extract-token.step';
import { LoadUserStep } from './guards/pipeline/steps/load-user.step';
import { VerifyJwtStep } from './guards/pipeline/steps/verify-jwt.step';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService<AppConfig, true>) => ({
        secret: configService.get('JWT_SECRET', { infer: true }),
        signOptions: {
          expiresIn: configService.get('JWT_EXPIRES_IN', { infer: true }),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    CheckPublicStep,
    ExtractTokenStep,
    VerifyJwtStep,
    LoadUserStep,
    CheckRolesStep,
    AuthPipeline,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
