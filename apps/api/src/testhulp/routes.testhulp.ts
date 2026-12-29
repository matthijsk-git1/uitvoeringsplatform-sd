import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { PUBLIEK, ROLLEN, TOEGANG_IN_USE_CASE } from '../authenticatie/decorators.js';

// Alle routes van een module, uit de metadata van de controllers, zonder de app te starten.

export type Klasse = abstract new (...args: never[]) => unknown;

export interface Route {
  /** Controller en methode, zoals `TakenController.handelAf`. */
  readonly naam: string;
  /** Zoals in docs/api/routes.md: `POST /meldingen/:id/oppakken`. */
  readonly route: string;
  readonly methode: string;
  readonly pad: string;
  readonly publiek: boolean;
  readonly rollen: readonly string[] | undefined;
  readonly toegangInUseCase: boolean;
}

/** De controllers van een module en van alles wat hij importeert. */
export function controllersVan(module: unknown, gezien = new Set<unknown>()): Klasse[] {
  // Een dynamische module is een object met een eigenschap module.
  const klasse = typeof module === 'object' && module !== null && 'module' in module ? module.module : module;
  if (typeof klasse !== 'function' || gezien.has(klasse)) return [];
  gezien.add(klasse);
  const eigen = (Reflect.getMetadata('controllers', klasse) ?? []) as Klasse[];
  const imports = (Reflect.getMetadata('imports', klasse) ?? []) as unknown[];
  return [...eigen, ...imports.flatMap((i) => controllersVan(i, gezien))];
}

function routesVanController(controller: Klasse): Route[] {
  const prototype = controller.prototype as Record<string, unknown>;
  return Object.getOwnPropertyNames(prototype)
    .filter((naam) => naam !== 'constructor')
    .flatMap((naam) => {
      const handler = prototype[naam];
      if (typeof handler !== 'function' || Reflect.getMetadata('path', handler) === undefined) return [];
      const lees = (sleutel: string): unknown =>
        Reflect.getMetadata(sleutel, handler) ?? Reflect.getMetadata(sleutel, controller);
      const delen = [Reflect.getMetadata('path', controller), Reflect.getMetadata('path', handler)] as string[];
      const pad = `/${delen
        .flatMap((deel) => deel.split('/'))
        .filter(Boolean)
        .join('/')}`;
      const methode = RequestMethod[Reflect.getMetadata('method', handler) as RequestMethod];
      return [
        {
          naam: `${controller.name}.${naam}`,
          route: `${methode} ${pad}`,
          methode,
          pad,
          publiek: lees(PUBLIEK) === true,
          rollen: lees(ROLLEN) as readonly string[] | undefined,
          toegangInUseCase: lees(TOEGANG_IN_USE_CASE) === true,
        },
      ];
    });
}

export const routesVan = (module: unknown): Route[] => controllersVan(module).flatMap(routesVanController);
