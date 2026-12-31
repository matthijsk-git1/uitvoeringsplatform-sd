import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  type GesteldeVraag,
  JEUGDREACTIEVRAAG_VELDEN,
  redenEerstLatenReageren,
  stelJeugdreactievraagOp,
} from './reactievraag.js';

// R-094 (docs/context/jeugd/regels.md). Synthetische inhoud.
const VRAAG: GesteldeVraag = {
  afwijking: 'School zegt iets anders MERKWOORD',
  gevraagdOp: kalenderdatum('2027-03-01'),
  uiterlijk: kalenderdatum('2027-03-15'),
  kanaal: 'post',
  reactie: null,
  verstuurd: true,
};
const STEUNT = { steuntOpAfwijkendeGegevens: true };
const REACTIE = { gereageerdOp: kalenderdatum('2027-03-05'), weg: 'balie', inhoud: 'Het klopt niet' } as const;
const reden = (vraag: Partial<GesteldeVraag>, dag: string) =>
  redenEerstLatenReageren(STEUNT, { ...VRAAG, ...vraag }, kalenderdatum(dag));

describe('eerst laten reageren bij Jeugd', () => {
  it('alleen als de afwijzing steunt op gegevens die afwijken', () => {
    const vandaag = kalenderdatum('2027-03-02');
    const openBrief = { ...VRAAG, verstuurd: false };
    expect(redenEerstLatenReageren(null, openBrief, vandaag)).toBeNull();
    expect(redenEerstLatenReageren({ steuntOpAfwijkendeGegevens: false }, openBrief, vandaag)).toBeNull();
    expect(redenEerstLatenReageren(STEUNT, undefined, vandaag)).toBe('reactie nog niet gevraagd');
  });

  it('wacht tot en met de laatste dag, of tot de reactie er is', () => {
    expect(reden({}, '2027-03-15')).toBe('reactie afwachten');
    expect(reden({}, '2027-03-16')).toBeNull();
    expect(reden({ reactie: REACTIE }, '2027-03-05')).toBeNull();
  });

  it('een brief die niet op tijd open kon, telt niet: de ouder kreeg de vraag niet', () => {
    expect(reden({ verstuurd: false }, '2027-03-15')).toBe('reactiebrief nog niet geopend');
    expect(reden({ verstuurd: false }, '2027-03-16')).toBe('reactie nog niet gevraagd');
    // Reageerde de ouder toch, dan kende hij de vraag.
    expect(reden({ verstuurd: false, reactie: REACTIE }, '2027-03-05')).toBeNull();
  });

  it('de vraag noemt de aanvraag en het kind, en de termijn', () => {
    const vraag = stelJeugdreactievraagOp(VRAAG, {
      aanvraagdatum: kalenderdatum('2027-02-08'),
      voorziening: 'ambulante jeugdhulp',
      kind: 'Kai Synthetisch',
    });
    expect(Object.keys(vraag).sort()).toEqual([...JEUGDREACTIEVRAAG_VELDEN].sort());
    expect(vraag.hoe).toContain('tot en met 15 maart 2027');
  });
});
