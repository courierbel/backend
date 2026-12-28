import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ZodValidationPipe } from 'nestjs-zod';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.useGlobalPipes(new ZodValidationPipe());

  app.enableCors({
    origin: [
      'http://localhost:3000',
      'http://spryfin.by',
      'https://spryfin.by',
      'http://178.172.244.168',
      'http://178.172.244.168:3000',
      'http://192.168.0.11:3000',
      'https://xn--e1ajsbm9bl.xn--90ais',
      'https://web-beta-steel-27.vercel.app',
      'https://web-courierbel.vercel.app',
    ],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  app.enableShutdownHooks();
  console.log('Server is running on port', process.env.PORT ?? 3000);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
