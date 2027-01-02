import type { Page } from 'playwright';
import { jeugdconsulent } from '../../../apps/werkplek/src/voorbeelden/ik.ts';
import { jeugdintrekkingsbrief } from '../../../apps/werkplek/src/voorbeelden/jeugdintrekkingsbrief.ts';
import {
  jeugdzaak,
  jeugdzaakBesluitTeruggestuurd,
  jeugdzaakBuitenHetPlatform,
  jeugdzaakBesluitTeVersturen,
  jeugdzaakBijnaTwaalfZonderPortaal,
  jeugdzaakGeblokkeerd,
  jeugdzaakGesloten,
  jeugdzaakGeslotenZonderCategorie,
  jeugdzaakInAndereGemeente,
  jeugdzaakIngetrokken,
  jeugdzaakIngetrokkenPerPost,
  jeugdzaakInBehandeling,
  jeugdzaakInOnderzoek,
  jeugdzaakLaatAntwoord,
  jeugdzaakMetAndereOuder,
  jeugdzaakMetBezwaar,
  jeugdzaakMetWoonplaats,
  jeugdzaakNaHetBesluit,
  jeugdzaakNaVerwijzingGeblokkeerd,
  jeugdzaakNaVerwijzingGetoetst,
  jeugdzaakNaVerwijzingInBehandeling,
  jeugdzaakNaVerwijzingTegengehouden,
  jeugdzaakTeSluiten,
  jeugdzaakToewijzingAfgekeurd,
  jeugdzaakToewijzingAfgerond,
  jeugdzaakToewijzingOpnieuw,
  jeugdzaakToewijzingUitkomstOnbekend,
  jeugdzaakToewijzingWacht,
  jeugdzaakDoorgestuurd,
  jeugdzaakZonderBericht,
  jeugdzaakZonderBesluitGesloten,
  jeugdzaakZonderBezwaar,
} from '../../../apps/werkplek/src/voorbeelden/jeugdzaak.ts';
import { gezagVastgesteld } from '../../../apps/werkplek/src/voorbeelden/jeugdgezag-opgevraagd.ts';
import { ok, type Scherm } from '../scherm.ts';

// Eén aanvraag voor jeugdhulp, voor de jeugdconsulent bij wie ze ligt (R-041 van jeugd): de hulpvraag, het kind, de
// ouder die aanvroeg, het gezag en de beslistermijn. Met gezamenlijk gezag legt de consulent vast wat er over de andere ouder
// bekend is (R-040), en een blokkade houdt de ouder in het portaal tegen (R-039). Vóór het besluit legt hij vast waar het
// kind zijn woonplaats heeft (R-047), en als er niets meer openstaat sluit hij het dossier (R-046). Zonder toegang hetzelfde als
// bij een nummer dat niet bestaat. Begon de zaak met een verwijzing van een arts (R-111 tot en met R-114), dan staat er wat de aanbieder vroeg.

const ZAAK = `GET /api/jeugd/aanvragen/${jeugdzaak.id}`;
const ADRES = `/jeugd/aanvragen/${jeugdzaak.id}`;
const GEZAG_OPVRAGEN = `POST /api/jeugd/aanvragen/${jeugdzaak.id}/gezag`;
const ANDERE_OUDER = `POST /api/jeugd/aanvragen/${jeugdzaak.id}/andere-ouder`;
const WOONPLAATS = `POST /api/jeugd/aanvragen/${jeugdzaak.id}/woonplaats`;
const OPNIEUW_VERSTUREN = 'POST /api/jeugd/aanvragen/JA-1/toewijzing/opnieuw-versturen';
const OPNIEUW = 'Toewijzing opnieuw versturen';
const KLAARZETTEN = 'Nieuw bericht klaarzetten';
const ZELF_AFRONDEN = 'POST /api/jeugd/aanvragen/JA-1/toewijzing/zelf-afronden';
const AFRONDEN = 'Toewijzing zelf afronden';
const AFHANDELEN = `POST /api/jeugd/aanvragen/${jeugdzaak.id}/taken/afhandelen`;
const BEKENDMAKING = 'bekendmaking aan de andere ouder';
const INTREKKEN = `POST /api/jeugd/aanvragen/${jeugdzaak.id}/intrekking`;
const INTREKKINGSBRIEF = `${INTREKKEN}/brief`;
const DOSSIER_SLUITEN = 'Dossier sluiten';
const VASTLEGGEN = 'Uitkomst over de andere ouder vastleggen';

const INGETROKKEN = 'Ja, de aanvraag is ingetrokken';
const TWEE_OUDERS = 'andere ouder heeft ook het gezag';

async function vulIntrekkenIn(pagina: Page): Promise<void> {
  await pagina.getByText('Aanvraag intrekken', { exact: true }).click();
  await pagina.getByLabel('Dag waarop de ouder dit liet weten').fill('2027-03-12');
  await pagina.getByRole('radio', { name: 'Per telefoon' }).check();
  await pagina.getByRole('button', { name: 'Intrekken vastleggen' }).click();
}

export const scherm: Scherm = {
  titel: 'Aanvraag jeugdhulp',
  wie: jeugdconsulent,
  toestanden: [
    {
      naam: 'toegewezen',
      beschrijving: 'Toegewezen en nog niet opgepakt: openen pakt niet op, daarvoor is de knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaak) },
      klaar: (pagina) => pagina.getByRole('button', { name: `Oppakken aanvraag ${jeugdzaak.zaaknummer}` }),
    },
    {
      naam: 'in-behandeling',
      beschrijving: 'Opgepakt: in behandeling, zonder knop',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInBehandeling) },
      klaar: (pagina) => pagina.getByText('in behandeling', { exact: true }),
    },
    {
      naam: 'gezag-in-onderzoek',
      beschrijving:
        'De bron zegt dat het gezag in onderzoek is: de ouder kan in het portaal niets, en de consulent ziet waarom',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInOnderzoek) },
      klaar: (pagina) => pagina.getByText(/^Houdt het besluit tegen: gezag in onderzoek\./),
    },
    {
      naam: 'andere-ouder-nodig',
      beschrijving: 'Twee ouders hebben samen het gezag, en er is nog niets over de andere ouder vastgelegd',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakMetAndereOuder) },
      klaar: (pagina) => pagina.getByRole('button', { name: VASTLEGGEN }),
    },
    {
      naam: 'andere-ouder-fout',
      beschrijving: 'Vastleggen zonder dag: de API weigert (422) en dat staat bij het veld',
      adres: ADRES,
      bff: {
        [ZAAK]: ok(jeugdzaakMetAndereOuder),
        [ANDERE_OUDER]: {
          status: 422,
          lichaam: { message: 'dag ontbreekt', error: 'Unprocessable Entity', statusCode: 422, reden: 'dag ontbreekt' },
        },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: VASTLEGGEN }).click();
        await pagina.getByRole('radio', { name: 'Niet bereikt' }).check();
        await pagina.getByRole('radio', { name: 'Telefoon', exact: true }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Vul de dag van het contact in.'),
    },
    {
      naam: 'andere-ouder-vastgelegd',
      beschrijving: 'Vastgelegd dat er geen bezwaar is gebleken: niets houdt het besluit nog tegen',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) => ok(eerder.includes(ANDERE_OUDER) ? jeugdzaakZonderBezwaar : jeugdzaakMetAndereOuder),
        [ANDERE_OUDER]: ok({ id: jeugdzaak.id, uitkomst: 'geen bezwaar gebleken' }),
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: VASTLEGGEN }).click();
        await pagina.getByRole('radio', { name: 'Geen bezwaar gebleken' }).check();
        await pagina.getByLabel('Dag van het contact').fill('2027-02-18');
        await pagina.getByRole('radio', { name: 'Telefoon', exact: true }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByText('Geen bezwaar gebleken (telefoon)'),
    },
    {
      naam: 'bezwaar',
      beschrijving: 'De andere ouder heeft bezwaar: een taak, en elke eerdere uitkomst blijft staan',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakMetBezwaar) },
      klaar: (pagina) => pagina.getByText('De andere ouder heeft bezwaar.'),
    },
    {
      naam: 'blokkeren',
      beschrijving: 'De ouder blokkeren: een reden uit een vaste lijst, geen vrije tekst',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInBehandeling) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Ouder blokkeren' }).click(),
      klaar: (pagina) => pagina.getByRole('form', { name: 'Ouder blokkeren' }),
    },
    {
      naam: 'bijna-twaalf-zonder-portaal',
      beschrijving: 'Wat het besluit straks tegenhoudt: geen berichten via het portaal, en een kind van elf',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakBijnaTwaalfZonderPortaal) },
      klaar: (pagina) => pagina.getByText(/^De ouder stemde niet in met berichten via het portaal\./),
    },
    {
      naam: 'geblokkeerd',
      beschrijving: 'De ouder is geblokkeerd, en het kind is intussen twaalf',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakGeblokkeerd) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Blokkade opheffen' }),
    },
    {
      naam: 'woonplaats-vastleggen',
      beschrijving: 'De woonplaats van het kind vastleggen: waar, en waarop dat rust (R-047)',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInBehandeling) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Woonplaats vastleggen' }).click(),
      klaar: (pagina) => pagina.getByRole('form', { name: 'Woonplaats van het kind' }),
    },
    {
      naam: 'woonplaats-vastgelegd',
      beschrijving: 'De woonplaats vastgelegd in deze gemeente: niets houdt het aanbieden daarop nog tegen',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) => ok(eerder.includes(WOONPLAATS) ? jeugdzaakMetWoonplaats : jeugdzaakInBehandeling),
        [WOONPLAATS]: ok({ id: jeugdzaak.id, uitkomst: 'in deze gemeente' }),
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: 'Woonplaats vastleggen' }).click();
        await pagina.getByRole('radio', { name: 'In deze gemeente' }).check();
        await pagina.getByRole('radio', { name: 'Het woonadres van het kind' }).check();
        await pagina.getByRole('button', { name: 'Vastleggen', exact: true }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Woonplaats opnieuw vastleggen' }),
    },
    {
      naam: 'andere-gemeente',
      beschrijving: 'Het kind heeft zijn woonplaats in een andere gemeente: deze gemeente kan niet besluiten',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInAndereGemeente) },
      klaar: (pagina) => pagina.getByText(/Het kind heeft zijn woonplaats in een andere gemeente\./),
    },
    {
      naam: 'besluit-teruggestuurd',
      beschrijving: 'De jeugdbesluitvormer stuurde het besluit terug: een taak met een link naar het besluit',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakBesluitTeruggestuurd) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar het besluit' }),
    },
    {
      naam: 'besluit-versturen',
      beschrijving: 'Vastgesteld voor een ouder zonder berichten via het portaal: de taak om het besluit te versturen',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakBesluitTeVersturen) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar het besluit' }),
    },
    {
      naam: 'na-het-besluit',
      beschrijving:
        'Het besluit is bekendgemaakt en de toewijzing geaccepteerd: twee taken die de consulent zelf afsluit',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakNaHetBesluit) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Taak afhandelen: Bevoegdheid veranderd' }),
    },
    {
      naam: 'taak-afgehandeld',
      beschrijving: 'Eén taak afgehandeld: de bevestiging, en de andere blijft staan',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) =>
          ok(
            eerder.includes(AFHANDELEN)
              ? { ...jeugdzaakNaHetBesluit, taken: ['bevoegdheid veranderd'] }
              : jeugdzaakNaHetBesluit,
          ),
        [AFHANDELEN]: ok({ id: jeugdzaak.id, taak: BEKENDMAKING }),
      },
      handeling: (pagina) =>
        pagina.getByRole('button', { name: 'Taak afhandelen: Bekendmaking aan de andere ouder' }).click(),
      klaar: (pagina) => pagina.getByRole('status').getByText(/is afgehandeld\.$/),
    },
    {
      naam: 'toewijzing-afgekeurd',
      beschrijving: 'De aanbieder keurde de toewijzing af: de taak zegt waarom, en opnieuw versturen kan',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakToewijzingAfgekeurd) },
      klaar: (pagina) => pagina.getByRole('button', { name: OPNIEUW }),
    },
    {
      naam: 'toewijzing-geen-contactgegeven',
      beschrijving: 'Opnieuw versturen geweigerd (422): de ouder deelt geen adres met het kind',
      adres: ADRES,
      bff: {
        [ZAAK]: ok(jeugdzaakToewijzingAfgekeurd),
        [OPNIEUW_VERSTUREN]: {
          status: 422,
          lichaam: {
            message: 'onvolledig',
            statusCode: 422,
            reden: 'onvolledig',
            ontbreekt: ['contactgegeven van de ouder'],
          },
        },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: OPNIEUW }).click();
        await pagina.getByRole('button', { name: KLAARZETTEN }).click();
      },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/^Er is geen nieuw bericht gemaakt/),
    },
    {
      naam: 'toewijzing-opnieuw',
      beschrijving: 'Opnieuw verstuurd: een nieuw bericht staat klaar, met hetzelfde toewijzingsnummer',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) =>
          ok(eerder.includes(OPNIEUW_VERSTUREN) ? jeugdzaakToewijzingOpnieuw : jeugdzaakToewijzingAfgekeurd),
        [OPNIEUW_VERSTUREN]: ok({ id: jeugdzaak.id, stand: 'klaargezet' }),
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: OPNIEUW }).click();
        await pagina.getByRole('button', { name: KLAARZETTEN }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^Er staat een nieuw bericht/),
    },
    {
      naam: 'toewijzing-wacht-op-gezag',
      beschrijving: 'Vlak voor het versturen klopte het gezag niet meer: het bericht blijft liggen, met een taak',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakToewijzingWacht) },
      klaar: (pagina) => pagina.getByText('Houdt de toewijzing tegen: toewijzing wacht op het gezag.'),
    },
    {
      naam: 'toewijzing-zelf-afronden',
      beschrijving:
        'Het bericht wacht en de consulent rondt de toewijzing zelf af: wat er niet meer kan, de uitkomst en de toelichting',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakToewijzingWacht) },
      handeling: (pagina) => pagina.getByRole('button', { name: AFRONDEN }).click(),
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, zelf afronden' }),
    },
    {
      naam: 'toewijzing-zelf-afronden-uitkomst-onbekend',
      beschrijving:
        'Van een eerdere poging is niet bekend of het bericht aankwam: dat staat bij het bericht en in het formulier',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakToewijzingUitkomstOnbekend) },
      handeling: (pagina) => pagina.getByRole('button', { name: AFRONDEN }).click(),
      klaar: (pagina) => pagina.getByText(/De aanbieder kan het bericht al hebben/),
    },
    {
      naam: 'toewijzing-zelf-afronden-fout',
      beschrijving: 'Zonder uitkomst (422): de melding bovenaan en de fout bij het veld',
      adres: ADRES,
      bff: {
        [ZAAK]: ok(jeugdzaakToewijzingWacht),
        [ZELF_AFRONDEN]: {
          status: 422,
          lichaam: { message: 'uitkomst ontbreekt', statusCode: 422, reden: 'uitkomst ontbreekt' },
        },
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: AFRONDEN }).click();
        await pagina.getByRole('button', { name: 'Ja, zelf afronden' }).click();
      },
      klaar: (pagina) => pagina.getByText('Kies een uitkomst.', { exact: true }),
    },
    {
      naam: 'toewijzing-ingetrokken',
      beschrijving: 'Zelf afgerond: het bericht is ingetrokken, met hoe het verder ging; het dossier kan dicht',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) => ok(eerder.includes(ZELF_AFRONDEN) ? jeugdzaakToewijzingAfgerond : jeugdzaakToewijzingWacht),
        [ZELF_AFRONDEN]: ok({ id: jeugdzaak.id, stand: 'ingetrokken' }),
      },
      async handeling(pagina) {
        await pagina.getByRole('button', { name: AFRONDEN }).click();
        await pagina.getByRole('radio', { name: 'Hulp op een andere manier toegewezen' }).check();
        await pagina.getByLabel('Toelichting').fill('De voogd en de aanbieder spraken telefonisch af. (synthetisch)');
        await pagina.getByRole('button', { name: 'Ja, zelf afronden' }).click();
      },
      klaar: (pagina) => pagina.getByRole('status').getByText(/^De toewijzing is afgerond/),
    },
    {
      naam: 'toewijzing-zonder-bericht',
      beschrijving: 'Geen bericht naar de aanbieder, met de reden: de consulent laat het zelf weten',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakZonderBericht) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Taak afhandelen: Aanbieder zelf laten weten' }),
    },
    {
      naam: 'dossier-sluiten',
      beschrijving: 'Niets meer open: de vraag voor het sluiten, dat niet terug kan (R-046)',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakTeSluiten) },
      async handeling(pagina) {
        await pagina.locator('summary', { hasText: DOSSIER_SLUITEN }).click();
        await pagina.getByRole('button', { name: DOSSIER_SLUITEN }).click();
      },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Ja, dossier sluiten' }),
    },
    {
      naam: 'dossier-gesloten',
      beschrijving: 'Gesloten: de categorie, de grondslag en de vroegste dag van vernietigen',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakGesloten) },
      klaar: (pagina) => pagina.getByText('Vroegste dag van vernietigen'),
    },
    {
      naam: 'dossier-zonder-categorie',
      beschrijving: 'Gesloten, maar de gemeente heeft voor Jeugd geen categorie: geen termijn',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakGeslotenZonderCategorie) },
      klaar: (pagina) => pagina.getByText(/^Geen categorie: de gemeente/),
    },
    {
      naam: 'dossier-laat-antwoord',
      beschrijving: 'De aanbieder antwoordde pas na het sluiten: één taak, en het dossier blijft dicht',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakLaatAntwoord) },
      klaar: (pagina) => pagina.getByRole('button', { name: 'Taak afhandelen: Antwoord na het sluiten' }),
    },
    {
      naam: 'intrekken-bevestigen',
      beschrijving: 'De ouder trekt de aanvraag in: de dag, de manier en de vraag met het gevolg (R-049)',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakInBehandeling) },
      handeling: vulIntrekkenIn,
      klaar: (pagina) => pagina.getByRole('button', { name: INGETROKKEN }),
    },
    {
      naam: 'intrekken-geweigerd',
      beschrijving: 'De andere ouder heeft ook het gezag (422): er is niets vastgelegd, en het systeem zegt waarom',
      adres: ADRES,
      bff: {
        [ZAAK]: ok(jeugdzaakMetAndereOuder),
        [INTREKKEN]: {
          status: 422,
          lichaam: { message: TWEE_OUDERS, error: 'Unprocessable Entity', statusCode: 422, reden: TWEE_OUDERS },
        },
      },
      async handeling(pagina) {
        await vulIntrekkenIn(pagina);
        await pagina.getByRole('button', { name: INGETROKKEN }).click();
      },
      klaar: (pagina) => pagina.getByText(/^Het intrekken is niet vastgelegd/),
    },
    {
      naam: 'ingetrokken',
      beschrijving: 'Ingetrokken: de dag, de manier en de bevestiging, en het dossier is dicht zonder categorie',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakIngetrokken) },
      klaar: (pagina) => pagina.getByRole('heading', { name: 'Aanvraag ingetrokken' }),
    },
    {
      naam: 'intrekking-brief',
      beschrijving: 'Zonder instemming met het portaal: de bevestiging om af te drukken, zonder adres',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakIngetrokkenPerPost), [INTREKKINGSBRIEF]: ok(jeugdintrekkingsbrief) },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Brief openen' }).click(),
      klaar: (pagina) => pagina.getByRole('article', { name: 'Uw aanvraag voor jeugdhulp is ingetrokken' }),
    },
    {
      naam: 'gesloten',
      beschrijving: 'De zaak is gesloten zonder besluit: dat staat bovenaan, met de weg om haar weer te openen (R-096)',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakZonderBesluitGesloten) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarom, of open de zaak weer' }),
    },
    {
      naam: 'doorgestuurd',
      beschrijving: 'De aanvraag is doorgestuurd naar wie erover gaat (R-095)',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakDoorgestuurd) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Bekijk waarheen en waarom' }),
    },
    {
      naam: 'niet-gevonden',
      beschrijving: 'Niet aan jou toegewezen, of het nummer bestaat niet: dezelfde zin',
      adres: ADRES,
      bff: { [ZAAK]: { status: 404 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/niet gevonden of niet aan jou toegewezen/),
    },
    {
      naam: 'na-verwijzing',
      beschrijving:
        'Begonnen met een verwijzing van de huisarts: wat de aanbieder vroeg, en eerst de toets en het gezag',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakNaVerwijzingInBehandeling) },
      klaar: (pagina) => pagina.getByRole('link', { name: 'Naar de toets' }),
    },
    {
      naam: 'na-verwijzing-gezag-opgevraagd',
      beschrijving: 'Het gezag is opgevraagd: twee ouders, die elk een brief krijgen',
      adres: ADRES,
      bff: {
        [ZAAK]: (eerder) =>
          ok(eerder.includes(GEZAG_OPVRAGEN) ? jeugdzaakNaVerwijzingGetoetst : jeugdzaakNaVerwijzingInBehandeling),
        [GEZAG_OPVRAGEN]: ok(gezagVastgesteld),
      },
      handeling: (pagina) => pagina.getByRole('button', { name: 'Gezag opvragen' }).click(),
      klaar: (pagina) => pagina.getByText(/^Het gezag is vastgesteld\./),
    },
    {
      naam: 'na-verwijzing-tegengehouden',
      beschrijving: 'De toets en het gezag houden toekennen tegen, elk met waarom',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakNaVerwijzingTegengehouden) },
      klaar: (pagina) => pagina.getByText(/past niet binnen het contract/).first(),
    },
    {
      naam: 'na-verwijzing-blokkade',
      beschrijving: 'Voor een van de ouders geldt een blokkade: er gaat geen brief, ook niet naar de ander',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakNaVerwijzingGeblokkeerd) },
      klaar: (pagina) => pagina.getByText(/geldt een blokkade\./),
    },
    {
      naam: 'buiten-het-platform',
      beschrijving: 'Een verwijzer die het systeem nog niet verwerkt: de consulent handelt de zaak erbuiten af',
      adres: ADRES,
      bff: { [ZAAK]: ok(jeugdzaakBuitenHetPlatform) },
      klaar: (pagina) => pagina.getByText(/Handel haar buiten het systeem af/),
    },
    {
      naam: 'niet-opgehaald',
      beschrijving: 'De aanvraag is niet op te halen',
      adres: ADRES,
      bff: { [ZAAK]: { status: 500 } },
      klaar: (pagina) => pagina.getByRole('alert').getByText(/kon niet worden opgehaald/),
    },
  ],
};
