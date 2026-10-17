import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class GezondheidController {
  @Get()
  status(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
