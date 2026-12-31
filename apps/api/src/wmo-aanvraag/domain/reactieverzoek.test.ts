import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  AFWIJKING_MAX,
  isReactieOpen,
  REACTIE_MAX,
  REACTIEVRAAG_VELDEN,
  redenEerstReageren,
  stelReactievraagOp,
  toetsReactie,
  toetsReactieverzoek,
} from './reactieverzoek.js';

// R-089 Eerst laten reageren (docs/context/wmo-aanvraag/regels.md). De gegevens van GC-308; die case staat bij de use case
// (`application/reactie-en-uitstel.test.ts`).
const VANDAAG = kalenderdatum('2027-02-10');
const UITERLIJK = kalenderdatum('2027-02-17');
const VRAAG = { afwijking: 'De wijkverpleging noemt hulp van een dochter.', uiterlijk: '2027-02-17' };
const REACTIE = {
  gereageerdOp: kalenderdatum('2027-02-12'),
  weg: 'telefoon',
  inhoud: 'Mijn dochter stopt ermee.',
} as const;

describe('R-089 de vraag', () => {
  it('goed: wat er afwijkt, gevraagd vandaag, en de laatste dag', () => {
    expect(toetsReactieverzoek({ ...VRAAG, afwijking: ` ${VRAAG.afwijking} ` }, VANDAAG)).toEqual({
      geldig: true,
      verzoek: { ...VRAAG, gevraagdOp: '2027-02-10' },
    });
  });

  it.each([
    [{ afwijking: '  ' }, 'afwijking ontbreekt'],
    [{ afwijking: 'x'.repeat(AFWIJKING_MAX + 1) }, 'afwijking te lang'],
    [{ uiterlijk: '2027-02-30' }, 'uiterste dag is geen datum'],
    [{ uiterlijk: undefined }, 'uiterste dag is geen datum'],
    [{ uiterlijk: '2027-02-10' }, 'uiterste dag niet na vandaag'],
    [{ uiterlijk: '2027-04-08' }, 'uiterste dag te ver weg'],
  ])('%j: %s', (anders, fout) => {
    expect(toetsReactieverzoek({ ...VRAAG, ...anders }, VANDAAG)).toEqual({ geldig: false, fout });
  });

  it('morgen mag, en precies acht weken ook', () => {
    expect(toetsReactieverzoek({ ...VRAAG, uiterlijk: '2027-02-11' }, VANDAAG).geldig).toBe(true);
    expect(toetsReactieverzoek({ ...VRAAG, uiterlijk: '2027-04-07' }, VANDAAG).geldig).toBe(true);
  });

  it('de tekst voor de cliënt: wat er afwijkt, tot wanneer, hoe, en wat er anders gebeurt; vaste velden', () => {
    const vraag = stelReactievraagOp(
      { afwijking: VRAAG.afwijking, gevraagdOp: VANDAAG, uiterlijk: UITERLIJK },
      { aanvraagdatum: kalenderdatum('2027-02-08'), voorziening: { id: 'x', naam: 'hulp bij het huishouden' } },
    );
    expect(Object.keys(vraag).sort()).toEqual([...REACTIEVRAAG_VELDEN].sort());
    expect(vraag).toMatchObject({ dagtekening: '2027-02-10', uiterlijk: '2027-02-17', afwijking: VRAAG.afwijking });
    expect(vraag.aanleiding).toContain('art. 4:7');
    expect(vraag.hoe).toContain('17 februari 2027');
  });
});

describe('R-089 de reactie', () => {
  const feiten = { gevraagdOp: VANDAAG, vandaag: kalenderdatum('2027-02-20') };
  const goed = { dag: '2027-02-12', weg: 'telefoon', inhoud: REACTIE.inhoud };

  it('goed, ook van na de laatste dag', () => {
    expect(toetsReactie(goed, feiten)).toEqual({ geldig: true, reactie: REACTIE });
    expect(toetsReactie({ ...goed, dag: '2027-02-19' }, feiten).geldig).toBe(true);
  });

  it.each([
    [{ weg: 'portaal' }, 'onbekende manier van reageren'],
    [{ dag: 'gisteren' }, 'dag van reageren is geen datum'],
    [{ dag: '2027-02-21' }, 'dag van reageren in de toekomst'],
    [{ dag: '2027-02-09' }, 'dag van reageren voor de vraag'],
    [{ inhoud: ' ' }, 'reactie ontbreekt'],
    [{ inhoud: 'x'.repeat(REACTIE_MAX + 1) }, 'reactie te lang'],
  ])('%j: %s', (anders, fout) => {
    expect(toetsReactie({ ...goed, ...anders }, feiten)).toEqual({ geldig: false, fout });
  });
});

describe('R-089 wanneer aanbieden kan', () => {
  const zonder = { uiterlijk: UITERLIJK, reactie: null };

  it('de vraag loopt tot en met de laatste dag, of tot er een reactie is', () => {
    expect(isReactieOpen(zonder, UITERLIJK)).toBe(true);
    expect(isReactieOpen(zonder, kalenderdatum('2027-02-18'))).toBe(false);
    expect(isReactieOpen({ ...zonder, reactie: REACTIE }, kalenderdatum('2027-02-12'))).toBe(false);
  });

  it('alleen een afwijzing op gegevens die afwijken wacht op de cliënt', () => {
    const steunt = { steuntOpAfwijkendeGegevens: true };
    expect(redenEerstReageren(null, zonder, VANDAAG)).toBeNull();
    expect(redenEerstReageren({ steuntOpAfwijkendeGegevens: false }, undefined, VANDAAG)).toBeNull();
    expect(redenEerstReageren({ steuntOpAfwijkendeGegevens: null }, undefined, VANDAAG)).toBeNull();
    expect(redenEerstReageren(steunt, undefined, VANDAAG)).toBe('reactie nog niet gevraagd');
    expect(redenEerstReageren(steunt, zonder, UITERLIJK)).toBe('reactie afwachten');
    expect(redenEerstReageren(steunt, zonder, kalenderdatum('2027-02-18'))).toBeNull();
    expect(redenEerstReageren(steunt, { ...zonder, reactie: REACTIE }, VANDAAG)).toBeNull();
  });
});
