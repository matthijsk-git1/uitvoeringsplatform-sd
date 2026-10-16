import { Module } from '@nestjs/common';
import { GezondheidModule } from './gezondheid/gezondheid.module.js';

@Module({ imports: [GezondheidModule] })
export class AppModule {}
