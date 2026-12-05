import { Module } from '@nestjs/common';
import { GereedheidController } from './gereedheid.controller.js';
import { GezondheidController } from './gezondheid.controller.js';

@Module({ controllers: [GezondheidController, GereedheidController] })
export class GezondheidModule {}
