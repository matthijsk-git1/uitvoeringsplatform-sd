import { stilstandBij } from '../../afwijzen/domain/aanvulling.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import { stilstandVan } from '../../inkomen/domain/aanvulling.js';
import { bepaalBeslistermijn as beslistermijnInkomen } from '../../inkomen/domain/beslistermijn.js';
import { bepaalBeslistermijn as beslistermijnJeugd } from '../../jeugd/domain/beslistermijn.js';
import { binnenDeTabel } from '../../kalender/domain/feestdagen.js';
import { dagenTussen, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  dringendheid,
  geplandeGrenzen,
  grensOp,
  KADERS,
  laatsteNummer,
  type Signaalgrensrij,
  type Termijn,
} from '../../signaalgrens/domain/signaalgrens.js';
import { bepaalBeslistermijn as beslistermijnWmo } from '../../wmo-aanvraag/domain/beslistermijn.js';
import { bepaalOnderzoekstermijn } from '../../wmo-melding/domain/onderzoekstermijn.js';
import type { Beheerfout } from './beheer.js';

// R-077 De beheerder kiest vanaf hoeveel dagen een termijn op `let op` staat (docs/context/wmo-melding/regels.md; ADR-0052, aanvulling 2026-12-29, deel 2;
// akkoord van Matthijs op 2026-12-28). Eigen productregel [P]. De termijnen zelf rekent elk domein uit. Vandaag komt binnen als parameter.

export interface Grenswens {
  readonly dagen: number;
  readonly ingangsdag: Kalenderdatum;
}

/** Zag de beheerder een oudere stand dan er nu is, dan overschrijft hij niet wat een ander intussen deed. */
const magVerder = (rijen: readonly Signaalgrensrij[], termijn: Termijn, gezien: number): Beheerfout | null =>
  gezien === laatsteNummer(rijen, termijn) ? null : 'intussen gewijzigd';

/** Een wijziging blijft tussen de laagste en de hoogste, gaat vandaag of later in, en verandert iets aan wat er op die dag zou gelden. */
export function magGrensIngaan(
  rijen: readonly Signaalgrensrij[],
  termijn: Termijn,
  { dagen, ingangsdag }: Grenswens,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  const { laagste, hoogste } = KADERS[termijn];
  if (dagen < laagste || dagen > hoogste) return 'dagen buiten de grenzen';
  if (ingangsdag < vandaag) return 'dag in het verleden';
  return grensOp(rijen, termijn, ingangsdag) === dagen ? 'niets veranderd' : null;
}

/** Vastleggen: ook de stand die de beheerder zag, moet nog kloppen. */
export const magGrensKiezen = (
  rijen: readonly Signaalgrensrij[],
  termijn: Termijn,
  gezien: number,
  wens: Grenswens,
  vandaag: Kalenderdatum,
): Beheerfout | null => magVerder(rijen, termijn, gezien) ?? magGrensIngaan(rijen, termijn, wens, vandaag);

/** Alleen wat nog moet ingaan, is terug te nemen; daarna is een nieuwe wijziging nodig. */
export function magGrensIntrekken(
  rijen: readonly Signaalgrensrij[],
  termijn: Termijn,
  gezien: number,
  ingangsdag: Kalenderdatum,
  vandaag: Kalenderdatum,
): Beheerfout | null {
  const fout = magVerder(rijen, termijn, gezien);
  if (fout !== null) return fout;
  const gepland = geplandeGrenzen(rijen, termijn, vandaag).some((g) => g.ingangsdag === ingangsdag);
  return gepland ? null : 'geen geplande wijziging';
}

/** Zaken waarvan deze termijn loopt, met dezelfde begindag. Alleen een aantal, geen zaken (BE-I1). */
export interface LopendeZaken {
  readonly begindag: Kalenderdatum;
  /** Als de gemeente om stukken vroeg (R-090 van wmo-aanvraag, R-094 van jeugd, R-061 van inkomen); bij een onderzoek altijd null. */
  readonly aanvulling: {
    readonly gevraagdOp: Kalenderdatum;
    readonly uiterlijk: Kalenderdatum;
    /** De dag waarop alles er was; null als er nog iets ontbreekt. */
    readonly aangevuldOp: Kalenderdatum | null;
  } | null;
  /** Uitstel waarmee de aanvrager instemde (R-089 van wmo-aanvraag, R-094 van jeugd); bij de andere termijnen leeg. */
  readonly uitstel: readonly Pick<Uitstelperiode, 'eersteDag' | 'laatsteDag'>[];
  readonly aantal: number;
}

/** De laatste dag van de termijn, zoals het domein haar uitrekent; null als ze nu stilstaat. */
function einddatumVan(
  termijn: Termijn,
  { begindag, aanvulling, uitstel }: LopendeZaken,
  vandaag: Kalenderdatum,
): Kalenderdatum | null {
  const metStilstand = (bepaal: typeof beslistermijnWmo | typeof beslistermijnJeugd) => {
    const stilstand = aanvulling && stilstandBij(aanvulling, aanvulling.aangevuldOp, vandaag);
    return bepaal(begindag, uitstel, stilstand).einddatum;
  };
  switch (termijn) {
    case 'wmo-onderzoek':
      return bepaalOnderzoekstermijn(begindag).einddatum;
    case 'wmo-beslissen':
      return metStilstand(beslistermijnWmo);
    case 'jeugd-beslissen':
      return metStilstand(beslistermijnJeugd);
    case 'inkomen-beslissen': {
      const stilstand = aanvulling && stilstandVan(aanvulling, aanvulling.aangevuldOp, vandaag);
      const { einddatum, staatStil } = beslistermijnInkomen(
        begindag,
        aanvulling && stilstand
          ? { gevraagdOp: aanvulling.gevraagdOp, dagen: stilstand.dagen, voorbij: stilstand.einde !== null }
          : null,
      );
      return staatStil ? null : einddatum;
    }
  }
}

/** Aantallen van vandaag, zodat te zien is wat alleen de grens verandert. */
export interface Signaalgevolgen {
  /** Van hoeveel zaken deze termijn loopt. Niet erbij: een zaak waarvan ze stilstaat, of waarvan het einde buiten de feestdagentabel valt. */
  readonly lopend: number;
  readonly letOpNu: number;
  readonly letOpStraks: number;
}

export function signaalgevolgen(
  termijn: Termijn,
  zaken: readonly LopendeZaken[],
  grens: { readonly nu: number; readonly straks: number },
  vandaag: Kalenderdatum,
): Signaalgevolgen {
  const lopend = zaken.flatMap((z) => {
    const einddatum = binnenDeTabel(
      () => einddatumVan(termijn, z, vandaag),
      () => null,
    );
    return einddatum === null ? [] : [{ over: dagenTussen(vandaag, einddatum), aantal: z.aantal }];
  });
  const tel = (rijen: typeof lopend) => rijen.reduce((som, { aantal }) => som + aantal, 0);
  const letOp = (vanaf: number) => tel(lopend.filter(({ over }) => dringendheid(over, vanaf) === 'let op'));
  return { lopend: tel(lopend), letOpNu: letOp(grens.nu), letOpStraks: letOp(grens.straks) };
}
