import { UnsecuredJWT } from 'jose';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseGemeente } from '../gemeente/gemeente.js';
import { leesAuthenticatieConfiguratie } from './configuratie.js';
import {
  AUDIENCE,
  KEYCLOAK_URL,
  issuerVan,
  maakTestSleutels,
  maakToken,
  type TestSleutels,
} from './sleutels.testhulp.js';
import { MEDEWERKERSROLLEN, NietGeauthenticeerd, TokenControle } from './token-controle.js';
import { TESTBSN_A, TESTNUMMER_ZONDER_ELFPROEF } from '../testhulp/bsn.testhulp.js';

const gemeenten = ['vlietdorp', 'heuvelstad'].map((g) => parseGemeente(g, ['vlietdorp', 'heuvelstad']));
const configuratie = leesAuthenticatieConfiguratie({ KEYCLOAK_URL, API_AUDIENCE: AUDIENCE }, gemeenten);

let sleutels: TestSleutels;
let controle: TokenControle;

beforeAll(async () => {
  // 'elders' heeft sleutels, maar staat niet in GEMEENTEN.
  sleutels = await maakTestSleutels(['vlietdorp', 'heuvelstad', 'elders']);
  controle = new TokenControle(configuratie, sleutels.bron);
});

const bearer = (token: string) => `Bearer ${token}`;

describe('TokenControle', () => {
  it('een inwoner krijgt het BSN uit de claim bsn (gesimuleerde DigiD, ADR-0025)', async () => {
    const token = await maakToken(sleutels, {
      realm: 'vlietdorp',
      rollen: ['inwoner'],
      sub: 'u-kees',
      bsn: TESTBSN_A,
    });

    expect(await controle.controleer(bearer(token))).toEqual({
      id: 'u-kees',
      gemeente: 'vlietdorp',
      rollen: ['inwoner'],
      bsn: TESTBSN_A,
    });
  });

  it.each([
    ['zonder claim bsn', undefined],
    ['met een BSN van acht cijfers', '00000012'],
    ['met negen cijfers die de elfproef niet halen', TESTNUMMER_ZONDER_ELFPROEF],
    ['met een BSN als getal', Number(TESTBSN_A)],
  ])('weigert een inwoner %s', async (_omschrijving, bsn) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner'], bsn });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  // Met de hand opgeschreven, en niet uit de code gelezen: zo valt het op als een rol uit de code verdwijnt (#624).
  const ROLLEN_VAN_EEN_MEDEWERKER = [
    'consulent',
    'teamleider',
    'toetser',
    'besluitvormer',
    'jeugdconsulent',
    'jeugdteamleider',
    'jeugdbesluitvormer',
    'inkomensconsulent',
    'inkomensteamleider',
    'inkomensbesluitvormer',
    'uitkeringsadministrateur',
  ];

  it('de tests hieronder kennen elke rol van een medewerker', () => {
    expect([...MEDEWERKERSROLLEN].sort()).toEqual([...ROLLEN_VAN_EEN_MEDEWERKER].sort());
  });

  it.each(ROLLEN_VAN_EEN_MEDEWERKER)(
    'weigert een token met inwoner en %s (ADR-0025; ADR-0037, optie 3A; ADR-0042, optie 2A; IN-E3)',
    async (rol) => {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['inwoner', rol], bsn: TESTBSN_A });

      await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
    },
  );

  // De rol systeem hoort alleen bij de vaste systeemactoren, zonder token (ADR-0025, aanvulling 2026-11-12).
  // Geen realm kent hem; staat hij toch in een token, dan weigeren we het hele token.
  it.each([[['systeem']], [['consulent', 'systeem']], [['inwoner', 'systeem']]])(
    'weigert een token met de rol systeem (%j)',
    async (rollen) => {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, bsn: TESTBSN_A });

      await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
    },
  );

  // De rol beheer hoort alleen bij de beheerrol van de database, zonder token (R-005, ADR-0035).
  it.each([[['beheer']], [['beheerder', 'beheer']], [['consulent', 'beheer']]])(
    'weigert een token met de rol beheer (%j)',
    async (rollen) => {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen });

      await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
    },
  );

  // Wie beheert, is geen consulent, teamleider of inwoner: anders geeft hij zichzelf toegang (ADR-0035, BH2, BE-S3).
  // Ook geen toetser of besluitvormer (ADR-0037, optie 3A; dreigingsmodel besluit.md, BS-S3).
  it.each([
    ...[...ROLLEN_VAN_EEN_MEDEWERKER, 'inwoner'].flatMap((rol) => [
      [['beheerder', rol]],
      // Wie goedkeurt ook niet; alleen samen met beheerder mag (R-079).
      [['goedkeurder', rol]],
    ]),
    [['beheerder', 'goedkeurder', 'toetser']],
  ])('weigert een token met de rol beheerder of goedkeurder en een andere rol (%j)', async (rollen) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, bsn: TESTBSN_A });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it.each([[['beheerder']], [['goedkeurder']], [['beheerder', 'goedkeurder']]])(
    'wie beheert of goedkeurt, krijgt de rollen %j, zonder BSN (ADR-0035; R-079)',
    async (rollen) => {
      const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, bsn: TESTBSN_A });

      expect(await controle.controleer(bearer(token))).toEqual({
        id: expect.any(String),
        gemeente: 'vlietdorp',
        rollen,
      });
    },
  );

  // De naam bij een wijziging van de inrichting (R-023; ADR-0034, aanvulling 2026-12-29).
  it.each([
    [['beheerder'], undefined, 'Bram Synthetisch', { naam: 'Bram Synthetisch' }],
    [['goedkeurder'], undefined, 'Gijs Synthetisch', { naam: 'Gijs Synthetisch' }],
    [['beheerder'], undefined, undefined, {}],
    [['beheerder'], undefined, { voor: 'Bram' }, {}],
    [['consulent'], undefined, 'Fatima Synthetisch', {}],
    [['inwoner'], TESTBSN_A, 'Kees Synthetisch', { bsn: TESTBSN_A }],
  ])('neemt van %j de naam alleen over bij wie beheert of goedkeurt', async (rollen, bsn, naam, verwacht) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, bsn, naam });

    expect(await controle.controleer(bearer(token))).toStrictEqual({
      id: 'gebruiker-vlietdorp',
      gemeente: 'vlietdorp',
      rollen,
      ...verwacht,
    });
  });

  // Toetser en besluitvormer zijn rollen per gemeente, los van het team; samen met teamleider of consulent mag
  // (besluit 5 en 7, PL5; ADR-0037, optie 3A).
  it.each([
    [['teamleider', 'toetser', 'besluitvormer']],
    [['teamleider', 'besluitvormer']],
    [['consulent', 'toetser']],
    [['consulent', 'jeugdconsulent']],
  ])('een medewerker met de rollen %j krijgt ze alle, zonder BSN', async (rollen) => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen, bsn: TESTBSN_A });

    expect(await controle.controleer(bearer(token))).toEqual({ id: expect.any(String), gemeente: 'vlietdorp', rollen });
  });

  it('een medewerker krijgt nooit een BSN, ook niet als het token er een heeft', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], bsn: TESTBSN_A });

    expect(await controle.controleer(bearer(token))).not.toHaveProperty('bsn');
  });

  it('een geldig token van de Vlietdorp-realm geeft gemeente vlietdorp met de rollen', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', rollen: ['consulent'], sub: 'u-fatima' });

    expect(await controle.controleer(bearer(token))).toEqual({
      id: 'u-fatima',
      gemeente: 'vlietdorp',
      rollen: ['consulent'],
    });
  });

  it('de gemeente volgt uit de issuer: een Heuvelstad-token geeft heuvelstad', async () => {
    const token = await maakToken(sleutels, { realm: 'heuvelstad' });

    expect((await controle.controleer(bearer(token))).gemeente).toBe('heuvelstad');
  });

  it.each([
    ['geen header', undefined],
    ['geen Bearer', 'Basic abc'],
    ['leeg token', 'Bearer '],
    ['geen JWT', 'Bearer dit-is-geen-token'],
  ])('weigert %s', async (_omschrijving, header) => {
    await expect(controle.controleer(header)).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een verlopen token', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', verlooptOver: '-1m' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een verkeerde audience', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', audience: 'account' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een issuer van een realm die niet in GEMEENTEN staat', async () => {
    const token = await maakToken(sleutels, { realm: 'elders' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een onbekende issuer, ook als die op een gemeente lijkt', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', issuer: 'http://elders.test/realms/vlietdorp' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een token met de Vlietdorp-issuer maar ondertekend met de Heuvelstad-sleutel', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', sleutelVan: 'heuvelstad' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een niet-ondertekend token (alg none)', async () => {
    const token = new UnsecuredJWT({ realm_access: { roles: ['consulent'] } })
      .setIssuer(issuerVan('vlietdorp'))
      .setAudience(AUDIENCE)
      .setSubject('u-indringer')
      .setExpirationTime('5m')
      .encode();

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });

  it('weigert een token zonder subject', async () => {
    const token = await maakToken(sleutels, { realm: 'vlietdorp', sub: '' });

    await expect(controle.controleer(bearer(token))).rejects.toBeInstanceOf(NietGeauthenticeerd);
  });
});
