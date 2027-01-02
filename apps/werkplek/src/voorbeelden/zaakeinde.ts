import { type Zaakeinde, zaakeindeSchema } from '../bff/zaakeinde';
import { kees } from './client';
import { beslistermijnLoopt, onderzoekUitgevoerd, zaakAfgerond } from './zaakkop';

// Hoe een zaak eindigde en wat nu kan (`GET /api/meldingen/:id/einde`, R-091 en R-092 van wmo-aanvraag). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = zaakeindeSchema;

/** Zonder aanvraag; het verslag is van 12 november 2026. */
export const zonderAanvraag: Zaakeinde = {
  zaaknummer: '2026-000002',
  cliënt: kees,
  betreft: 'melding',
  ontvangenOp: '2026-11-02',
  doorsturing: null,
  verloop: [],
  doorsturenKanNiet: null,
  sluitenKanNiet: null,
  heropenenKan: false,
  sluitredenen: ['cliënt wil niet verder', 'geen aanvraag gedaan', 'dubbel', 'overleden'],
  geenAanvraagVanaf: '2026-12-25',
  zaakkop: onderzoekUitgevoerd,
};

/** Met een aanvraag, en het besluit ligt bij een ander. */
export const besluitAangeboden: Zaakeinde = {
  ...zonderAanvraag,
  betreft: 'aanvraag',
  ontvangenOp: '2026-11-16',
  doorsturenKanNiet: 'besluit aangeboden',
  sluitredenen: ['dubbel', 'overleden'],
  geenAanvraagVanaf: null,
  zaakkop: beslistermijnLoopt,
};

export const metAanvraag: Zaakeinde = { ...besluitAangeboden, doorsturenKanNiet: null };

/** Gesloten omdat er geen aanvraag kwam; de bevestiging gaat per post. Eerder ook al eens gesloten en geopend. */
export const gesloten: Zaakeinde = {
  ...zonderAanvraag,
  verloop: [
    {
      handeling: 'gesloten',
      dag: '2026-11-20',
      door: 'Fatima Bouzid',
      reden: 'cliënt wil niet verder',
      latenWeten: { dag: '2026-11-19', weg: 'telefoon' },
      andereZaak: null,
      kanaal: 'post',
      bijAanvraag: false,
    },
    {
      handeling: 'heropend',
      dag: '2026-11-23',
      door: 'Fatima Bouzid',
      reden: null,
      latenWeten: null,
      andereZaak: null,
      kanaal: null,
      bijAanvraag: false,
    },
    {
      handeling: 'gesloten',
      dag: '2026-12-28',
      door: 'Fatima Bouzid',
      reden: 'geen aanvraag gedaan',
      latenWeten: null,
      andereZaak: null,
      kanaal: 'post',
      bijAanvraag: false,
    },
  ],
  doorsturenKanNiet: 'zaak gesloten',
  sluitenKanNiet: 'zaak gesloten',
  heropenenKan: true,
  sluitredenen: [],
  zaakkop: { ...onderzoekUitgevoerd, status: 'gesloten', termijnstatus: null },
};

export const doorgestuurd: Zaakeinde = {
  ...zonderAanvraag,
  doorsturing: {
    soort: 'andere gemeente',
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2026-11-19',
    reden: 'U woont sinds 1 november in Heuvelstad. Die gemeente gaat over uw ondersteuning.',
    vastgelegdOp: '2026-11-20',
    door: 'Fatima Bouzid',
    kanaal: 'portaal',
  },
  doorsturenKanNiet: 'doorgestuurd',
  sluitenKanNiet: 'doorgestuurd',
  sluitredenen: [],
  zaakkop: { ...zaakAfgerond, termijn: 'onderzoekstermijn' },
};

/** Het besluit is al vastgesteld: niets kan meer. */
export const alVastgesteld: Zaakeinde = {
  ...metAanvraag,
  doorsturenKanNiet: 'al vastgesteld',
  sluitenKanNiet: 'al vastgesteld',
  sluitredenen: [],
};
