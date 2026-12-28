import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/decorators/public.decorator';

@Controller()
export class AppController {
  @Public()
  @Get('healthz')
  healthCheck(): string {
    return 'OK';
  }

  @Public()
  @Get('')
  getVersion(): string {
    return '1.0.0';
  }
}
