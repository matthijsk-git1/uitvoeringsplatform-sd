import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from '../../wmo-melding/domain/feestdagen.js';
import { type Kalenderdatum, formatteerLang, plusDagen } from '../../wmo-melding/domain/kalenderdatum.js';

// R-026 De beslistermijn (docs/context/wmo-aanvraag/regels.md).
// - B-001, Wmo 2015 art. 2.3.5 lid 2 [F]: de beschikking binnen twee weken na ontvangst van de aanvraag.
// - Besluit 3 [P], dezelfde telwijze als R-001: de aanvraagdatum is dag 0; het einde is 14 kalenderdagen later.
// - B-006, Atw art. 1 lid 1 [F]: valt het einde op een zaterdag, zondag of feestdag, dan eindigt de termijn op de
//   eerstvolgende dag die dat niet is. Dezelfde feestdagentabel als R-001; buiten de tabel een fout (ADR-0015).
// - Atw art. 2 (minstens twee werkdagen in de termijn) is niet gebouwd [A]: bij veertien dagen is dat nooit
//   beslissend; beslistermijn.test.ts loopt elke aanvraagdatum in de jaren van de tabel na.
// - Geen opschorting (besluit 3; B3).

const TWEE_WEKEN_IN_DAGEN = 14;

export interface Beslistermijn {
  readonly regel: 'R-026';
  readonly aanvraagdatum: Kalenderdatum;
  /** Aanvraagdatum + 14 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly tweeWekenNaAanvraag: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  /** Waarom het einde verschoof; null als twee weken na de aanvraag een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

export function bepaalBeslistermijn(aanvraagdatum: Kalenderdatum): Beslistermijn {
  const tweeWekenNaAanvraag = plusDagen(aanvraagdatum, TWEE_WEKEN_IN_DAGEN);
  const reden = geenWerkdagVolgensAtw(tweeWekenNaAanvraag);
  const einddatum = eersteWerkdagVanaf(tweeWekenNaAanvraag);

  const aanvraag = formatteerLang(aanvraagdatum);
  const einde = formatteerLang(einddatum);

  if (reden === null) {
    return {
      regel: 'R-026',
      aanvraagdatum,
      tweeWekenNaAanvraag,
      einddatum,
      verschuiving: null,
      uitleg: `De gemeente beslist uiterlijk op ${einde}: twee weken na de aanvraag van ${aanvraag} (Wmo 2015, art. 2.3.5 lid 2).`,
      bronnen: ['B-001'],
    };
  }

  return {
    regel: 'R-026',
    aanvraagdatum,
    tweeWekenNaAanvraag,
    einddatum,
    verschuiving: { van: tweeWekenNaAanvraag, reden },
    uitleg:
      `De gemeente beslist uiterlijk op ${einde}: twee weken na de aanvraag van ${aanvraag} ` +
      `valt op een ${reden.soort}, daarom schuift het einde naar de eerstvolgende werkdag ` +
      '(Wmo 2015, art. 2.3.5 lid 2; Algemene termijnenwet, art. 1).',
    bronnen: ['B-001', 'B-006'],
  };
}

export interface BinnenBeslistermijn {
  readonly regel: 'R-026';
  readonly binnenTermijn: boolean;
}

/**
 * Is de beschikking binnen de beslistermijn bekendgemaakt? De dag van bekendmaken (R-030) ligt op of vóór het einde.
 * Afgeleid, niet opgeslagen; geen dwangsom en geen vlag (R-026; concept-case GC-154).
 */
export function binnenBeslistermijn(dagVanBekendmaken: Kalenderdatum, einddatum: Kalenderdatum): BinnenBeslistermijn {
  return { regel: 'R-026', binnenTermijn: dagVanBekendmaken <= einddatum };
}
