import { Global, Module, type OnModuleDestroy } from '@nestjs/common';
import { leesConfiguratie } from '../gemeente/configuratie.js';
import { leesObjectopslagConfiguratie } from './configuratie.js';
import { Objectopslag } from './objectopslag.js';

/** De objectopslag per gemeente (ADR-0030), voor elke module; de gemeenten komen uit GEMEENTEN. */
@Global()
@Module({
  providers: [
    {
      provide: Objectopslag,
      useFactory: () =>
        new Objectopslag(
          leesObjectopslagConfiguratie(
            process.env,
            leesConfiguratie(process.env).gemeenten.map((g) => g.gemeente),
          ),
        ),
    },
  ],
  exports: [Objectopslag],
})
export class ObjectopslagModule implements OnModuleDestroy {
  constructor(private readonly objectopslag: Objectopslag) {}

  onModuleDestroy(): void {
    this.objectopslag.sluit();
  }
}
