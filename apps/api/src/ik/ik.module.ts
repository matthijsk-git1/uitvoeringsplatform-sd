import { Module } from '@nestjs/common';
import { IkController } from './ik.controller.js';

@Module({ controllers: [IkController] })
export class IkModule {}
