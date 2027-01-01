import { type Jeugdzaakeinde, jeugdzaakeindeSchema } from '../bff/jeugdzaakeinde';
import { kai, kaiGesloten } from './jeugdzaakkop';

// Hoe een Jeugdzaak eindigde en wat nu kan (`GET /api/jeugd/aanvragen/:id/einde`, R-095 en R-096 van jeugd). Alleen synthetisch.
// Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdzaakeindeSchema;

/** Het kind woont hier, of de woonplaats is nog niet vastgelegd: dan niet naar een andere gemeente. */
export const jeugdeindeMogelijk: Jeugdzaakeinde = {
  zaaknummer: '2026-000041',
  voorziening: 'ambulante jeugdhulp',
  ontvangenOp: '2027-02-08',
  doorsturing: null,
  verloop: [],
  doorsturenKanNiet: null,
  andereGemeenteKanNiet: 'woonplaats niet in een andere gemeente',
  sluitenKanNiet: null,
  heropenenKan: false,
  sluitredenen: ['dubbel', 'overleden'],
  zaakkop: kai,
};

export const jeugdeindeWoontElders: Jeugdzaakeinde = { ...jeugdeindeMogelijk, andereGemeenteKanNiet: null };

export const jeugdeindeBesluitAangeboden: Jeugdzaakeinde = {
  ...jeugdeindeMogelijk,
  doorsturenKanNiet: 'besluit aangeboden',
};

export const jeugdeindeNietOpgepakt: Jeugdzaakeinde = {
  ...jeugdeindeMogelijk,
  doorsturenKanNiet: 'nog niet opgepakt',
  sluitenKanNiet: 'nog niet opgepakt',
  sluitredenen: [],
  zaakkop: { ...kai, stand: 'toegewezen' },
};

/** Gesloten als dubbel; de bevestiging gaat per post. Eerder ook al eens gesloten en geopend. */
export const jeugdzaakDubbelGesloten: Jeugdzaakeinde = {
  ...jeugdeindeMogelijk,
  verloop: [
    {
      handeling: 'gesloten',
      vastgelegdOp: '2027-02-12',
      door: 'Jasmijn Synthetisch',
      reden: 'dubbel',
      andereZaak: '2026-000037',
      kanaal: 'post',
    },
    {
      handeling: 'heropend',
      vastgelegdOp: '2027-02-15',
      door: 'Jasmijn Synthetisch',
      reden: null,
      andereZaak: null,
      kanaal: null,
    },
    {
      handeling: 'gesloten',
      vastgelegdOp: '2027-02-17',
      door: 'Jasmijn Synthetisch',
      reden: 'dubbel',
      andereZaak: '2026-000038',
      kanaal: 'post',
    },
  ],
  doorsturenKanNiet: 'zaak gesloten',
  sluitenKanNiet: 'zaak gesloten',
  heropenenKan: true,
  sluitredenen: [],
  zaakkop: kaiGesloten,
};

/** Er gaat niets uit, en niet omdat de ouder het gezag mist. */
export const jeugdzaakNaOverlijden: Jeugdzaakeinde = {
  ...jeugdzaakDubbelGesloten,
  verloop: [
    {
      handeling: 'gesloten',
      vastgelegdOp: '2027-02-17',
      door: 'Jasmijn Synthetisch',
      reden: 'overleden',
      andereZaak: null,
      kanaal: null,
    },
  ],
};

export const jeugdaanvraagDoorgestuurd: Jeugdzaakeinde = {
  ...jeugdeindeWoontElders,
  doorsturing: {
    soort: 'andere gemeente',
    naar: 'Gemeente Heuvelstad',
    doorgestuurdOp: '2027-02-10',
    reden: 'Uw kind woont sinds 1 februari in Heuvelstad. Die gemeente gaat over de jeugdhulp.',
    vastgelegdOp: '2027-02-11',
    door: 'Jasmijn Synthetisch',
    kanaal: 'portaal',
  },
  doorsturenKanNiet: 'doorgestuurd',
  sluitenKanNiet: 'doorgestuurd',
  sluitredenen: [],
  zaakkop: kaiGesloten,
};
