import { describe, expect, it } from 'vitest';
import type { AuditRegel } from '../../audit/audittrail.js';
import { type GemeenteId, parseGemeente } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { AFGERONDE_ZAAK_VELDEN, type AfgerondeZaak, AfgerondBekijken } from './afgerond-bekijken.js';
import { GeenConsulent } from './werkvoorraad-bekijken.js';

// R-004 De eigen afgeronde zaken, nog zes weken (docs/context/wmo-melding/regels.md; ADR-0024 P6). Synthetische gegevens [A].

const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const FATIMA = { id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] };

const zaak = (id: string, afgerondOp: string, anders: Partial<AfgerondeZaak> = {}): AfgerondeZaak => ({
  id,
  zaaknummer: `2027-${id}`,
  meldingsdatum: kalenderdatum('2027-01-11'),
  afgerondOp: kalenderdatum(afgerondOp),
  wijze: 'besluit bekendgemaakt',
  ...anders,
});

function opzet(rijen: AfgerondeZaak[]) {
  const gevraagd: { gemeente: GemeenteId; consulent: string; vanaf: string }[] = [];
  const audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  const bekijken = new AfgerondBekijken(
    {
      afgerondeVan: async (gemeente, consulent, vanaf) => {
        gevraagd.push({ gemeente, consulent, vanaf });
        return rijen;
      },
    },
    { schrijf: async (gemeente, regel) => void audit.push({ gemeente, regel }) },
    () => kalenderdatum('2027-03-30'),
  );
  return { bekijken, audit, gevraagd };
}

describe('AfgerondBekijken (R-004)', () => {
  it('wat binnen de zes weken is afgerond, het nieuwste eerst, met een auditregel per getoonde zaak', async () => {
    const { bekijken, audit, gevraagd } = opzet([
      zaak('000001', '2027-02-15'),
      zaak('000002', '2027-03-01', { wijze: 'aanvraag ingetrokken' }),
      zaak('000003', '2027-02-10'),
      zaak('000004', '2027-03-01'),
    ]);

    const uit = await bekijken.voor(FATIMA);

    expect(uit.peildatum).toBe('2027-03-30');
    // 10 februari plus zes weken is 24 maart: voorbij.
    expect(uit.zaken.map((z) => [z.id, z.wijze])).toEqual([
      ['000002', 'aanvraag ingetrokken'],
      ['000004', 'besluit bekendgemaakt'],
      ['000001', 'besluit bekendgemaakt'],
    ]);
    expect(audit).toEqual(
      ['000002', '000004', '000001'].map((objectId) => ({
        gemeente: vlietdorp,
        regel: {
          actor: 'u-fatima',
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId,
          doel: 'onderzoek',
        },
      })),
    );
    expect(gevraagd).toEqual([{ gemeente: vlietdorp, consulent: 'u-fatima', vanaf: expect.any(String) }]);
    // Ruim genoeg voor elke verschuiving, zodat de opslag niets weglaat wat de regel nog toont.
    expect((gevraagd[0]?.vanaf ?? '') <= '2027-02-15').toBe(true);
  });

  it('alleen de vaste velden: wat de opslag te veel geeft, komt er niet door', async () => {
    const { bekijken } = opzet([{ ...zaak('000001', '2027-03-01'), naam: 'Synthetisch: Kees' } as AfgerondeZaak]);

    const [regel] = (await bekijken.voor(FATIMA)).zaken;

    expect(Object.keys(regel ?? {})).toEqual([...AFGERONDE_ZAAK_VELDEN]);
    expect(AFGERONDE_ZAAK_VELDEN).toEqual(['id', 'zaaknummer', 'meldingsdatum', 'afgerondOp', 'wijze']);
  });

  it.each([['teamleider'], ['toetser'], ['besluitvormer'], ['jeugdconsulent'], ['beheerder'], ['inwoner']])(
    'de rol %s krijgt niets, en er wordt niets gelezen of vastgelegd',
    async (rol) => {
      const { bekijken, audit, gevraagd } = opzet([zaak('000001', '2027-03-01')]);

      await expect(bekijken.voor({ ...FATIMA, rollen: [rol] })).rejects.toBeInstanceOf(GeenConsulent);

      expect([audit, gevraagd]).toEqual([[], []]);
    },
  );
});
