import { ForbiddenException, type INestApplication } from '@nestjs/common';
import type { App } from './app-soort.js';
import { CsrfGuard, csrfInOrde } from './auth/csrf.guard.js';
import { SESSIES } from './auth/poorten.js';
import type { Configuratie } from './configuratie.js';
import { GROTE_JSON_LIMIET, groteJsonOp, type ToegangVoorDeBody, VERSLAG_JSON_LIMIET } from './grote-json.js';
import { OnverwachteFoutFilter } from './log/onverwachte-fout.filter.js';
import { metVerzoeknummer, nieuwVerzoeknummer, VERZOEKKOP } from './log/verzoeknummer.js';
import type { SessieService } from './sessie/sessie.service.js';

interface GroteRoute {
  readonly pad: RegExp;
  readonly methode: 'POST' | 'PUT';
  readonly limiet: number;
}

/**
 * De routes met een grotere body per app. De ene handeling met een grote body (7 MB; ADR-0030, DOC4): een document
 * toevoegen in de werkplek (bij een melding, een aanvraag jeugdhulp of, na de toekenning, een aanvraag bijstand) of een aanvraag bijstand op papier aannemen (R-097 van inkomen), een
 * persoonlijk plan indienen in het portaal (R-020) of een stuk bij een aanvraag bijstand toevoegen (R-060 en R-070 van
 * inkomen). En in de werkplek het concept van het verslag bijwerken en een correctie verwerken, tot 1 MB (dreigingsmodel verslag D2, VS4). Elders,
 * ook op de routes van de andere app, 100 kB.
 */
export const GROTE_ROUTES: Readonly<Record<App, readonly GroteRoute[]>> = {
  werkplek: [
    {
      pad: /^\/api\/(meldingen|(jeugd|inkomen)\/aanvragen)\/[^/]+\/documenten\/?$/,
      methode: 'POST',
      limiet: GROTE_JSON_LIMIET,
    },
    { pad: /^\/api\/inkomen\/papieren-aanvragen\/?$/, methode: 'POST', limiet: GROTE_JSON_LIMIET },
    { pad: /^\/api\/meldingen\/[^/]+\/verslag\/?$/, methode: 'PUT', limiet: VERSLAG_JSON_LIMIET },
    {
      pad: /^\/api\/meldingen\/[^/]+\/verslag\/correcties\/[^/]+\/verwerken\/?$/,
      methode: 'POST',
      limiet: VERSLAG_JSON_LIMIET,
    },
  ],
  portaal: [
    { pad: /^\/api\/portaal\/meldingen\/[^/]+\/persoonlijk-plan\/?$/, methode: 'POST', limiet: GROTE_JSON_LIMIET },
    {
      pad: /^\/api\/portaal\/inkomen\/aanvragen\/[^/]+\/documenten\/?$/,
      methode: 'POST',
      limiet: GROTE_JSON_LIMIET,
    },
  ],
};

/** Instellingen die voor elke BFF-instantie gelden, ook in tests. */
export function pasInstellingenToe(
  app: INestApplication,
  { app: soort, vertrouwdeProxyHops }: Pick<Configuratie, 'app' | 'vertrouwdeProxyHops'>,
): void {
  const express = app.getHttpAdapter().getInstance() as {
    disable(instelling: string): void;
    set(instelling: string, waarde: unknown): void;
  };
  // Geen X-Powered-By: verraadt het framework zonder dat iemand het nodig heeft.
  express.disable('x-powered-by');
  // Het adres van de afzender (de inloglimiet, D1): achter n vertrouwde proxy's het n-de adres van
  // achteren in X-Forwarded-For. Wat de afzender er zelf vóór zet, telt zo niet mee.
  if (vertrouwdeProxyHops > 0) express.set('trust proxy', vertrouwdeProxyHops);
  // Als eerste een nummer voor dit verzoek (AUD-009; ADR-0003, aanvulling 2026-12-25): in elke logregel, naar de API en in het antwoord, zodat
  // een foutscherm het kan tonen. Altijd een eigen nummer: een nummer van de browser telt niet.
  app.use((_verzoek: unknown, antwoord: { setHeader(naam: string, waarde: string): unknown }, verder: () => void) => {
    const nummer = nieuwVerzoeknummer();
    antwoord.setHeader(VERZOEKKOP, nummer);
    metVerzoeknummer(nummer, verder);
  });
  // Geen antwoord in een cache (dreigingsmodel verslag I5, VS1): niet wie je bent (/auth/ik), niet een redirect
  // met een cookie, en niet /api/*. Vóór alles wat kan weigeren, dus ook op elke weigering van de BFF zelf (401, 403, 404, 413,
  // 502, 504). Op /api/* geeft de proxy daarna de Cache-Control van de API door, als die er een zet.
  app.use((_verzoek: unknown, antwoord: { setHeader(naam: string, waarde: string): unknown }, verder: () => void) => {
    antwoord.setHeader('Cache-Control', 'no-store');
    verder();
  });
  // Alleen de grote routes van deze app mogen een grotere body hebben; elders blijft 100 kB. nginx laat op de
  // documenten en het persoonlijk plan 7 MB toe en elders 1 MB; de grens per app bewaakt de BFF. Vóór het lezen
  // dezelfde controles als daarna de guard (403) en de proxy (401), in die volgorde: wie niet mag, laat de BFF
  // geen grote body lezen (DOC4).
  const toegang: ToegangVoorDeBody = async (verzoek) => {
    if (!csrfInOrde(verzoek)) throw new ForbiddenException();
    await app.get<SessieService>(SESSIES).geldigeSessie(verzoek);
  };
  for (const { pad, methode, limiet } of GROTE_ROUTES[soort]) app.use(groteJsonOp(pad, toegang, limiet, methode));
  // Op elke route, ook toekomstige: een wijzigend verzoek zonder de eigen header is geweigerd.
  app.useGlobalGuards(new CsrfGuard());
  // Een onverwachte fout in de log met de gemeente uit de sessie en de soort van de fout, zonder melding of stack,
  // zoals in de API (besluit B9; ADR-0003; dreigingsmodel I7). Het antwoord aan de browser blijft dat van NestJS.
  // De sessieopslag pas bij een fout ophalen: niet elke testopstelling heeft hem, en dan is de gemeente "-".
  app.useGlobalFilters(
    new OnverwachteFoutFilter(app.getHttpAdapter(), (verzoek) => app.get<SessieService>(SESSIES).gemeenteVan(verzoek)),
  );
}
