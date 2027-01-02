import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import {
  AF_TE_SLUITEN_TAKEN,
  jeugdaanvraagscherm,
  type Jeugdtaak,
  TAKEN_DIE_VANZELF_VERDWIJNEN,
  TOEWIJZINGSTAKEN,
} from './bff/jeugd';
import { rondToewijzingZelfAf, sluitTaakAf } from './bff/jeugdhandeling';
import { AFRONDFORMULIER, JeugdAfronden } from './JeugdAfronden';
import { type Handelprops, Openklapper, useHandeling } from './Jeugdhandeling';

// De open taken bij een aanvraag voor jeugdhulp (R-039, R-040 en R-043 tot en met R-046 van jeugd). De API leidt ze af. Een taak
// verdwijnt vanzelf als er niets meer te doen is; vraagt ze een oordeel dat het systeem niet kan zien, dan sluit de consulent haar
// hier af. Gaat ze over de toewijzing, dan met hoe het met de hulp verder gaat; wacht het bericht nog, dan trekt hij het daarmee in.

export const JEUGDTAAK: Record<Jeugdtaak, { naam: string; uitleg: string }> = {
  'andere ouder': {
    naam: 'Andere ouder',
    uitleg: 'De andere ouder met gezag heeft bezwaar of is niet bereikt. Leg vast wat er daarna uitkomt.',
  },
  'kind twaalf geworden': {
    naam: 'Kind twaalf geworden',
    uitleg:
      'De ouder kan de aanvraag niet meer in het portaal bekijken. Is er nog geen besluit, dan gaat het straks per post, ook als de ouder berichten via het portaal wilde. Bespreek de aanvraag met het kind en de ouder.',
  },
  'besluit teruggestuurd': {
    naam: 'Besluit teruggestuurd',
    uitleg:
      'De jeugdbesluitvormer stuurde het besluit terug. Lees de reden bij het besluit, pas het aan en bied het opnieuw aan. De beslistermijn loopt door.',
  },
  'besluit opnieuw aanbieden': {
    naam: 'Besluit opnieuw aanbieden',
    uitleg:
      'Na het aanbieden is er iets veranderd, zoals wie het besluit ondertekent, de aanbieder of een aanvulling van de aanvraag. Het besluit wacht daardoor niet meer op vaststellen. Open het besluit om te zien wat, en bied het opnieuw aan.',
  },
  'besluit versturen': {
    naam: 'Besluit versturen',
    uitleg:
      'Het besluit is vastgesteld en gaat per post naar de ouder. Druk de brief af, en leg vast wanneer hij is verstuurd. Pas dan is het besluit bekendgemaakt.',
  },
  'gezag vaststellen': {
    naam: 'Gezag vaststellen',
    uitleg:
      'Volgens de gezagsbron staat niet vast welke ouder het gezag heeft. Zonder dat kan er geen besluit en geen brief uit. Zoek het uit, en vraag het gezag daarna opnieuw op.',
  },
  'blokkade bij een ouder': {
    naam: 'Blokkade bij een ouder',
    uitleg:
      'Voor een ouder met gezag geldt een blokkade. Zolang die er is, gaat er geen brief naar een van de ouders. Zoek uit of de blokkade nog klopt.',
  },
  'buiten het platform afhandelen': {
    naam: 'Buiten het platform afhandelen',
    uitleg:
      'Dit systeem verwerkt nu alleen verwijzingen van een huisarts, een jeugdarts of een medisch specialist, voor een kind onder de twaalf. Deze verwijzing valt daarbuiten. Handel haar buiten het systeem af, en antwoord de aanbieder zelf.',
  },
  'bevoegdheid veranderd': {
    naam: 'Bevoegdheid veranderd',
    uitleg:
      'De ouder die aanvroeg mocht bij de laatste toets niet voor dit kind handelen. Bij Gezag staat wat de bron zei. Zoek uit wie nu het gezag heeft, en wat dat voor de aanvraag betekent.',
  },
  'bekendmaking aan de andere ouder': {
    naam: 'Bekendmaking aan de andere ouder',
    uitleg:
      'De andere ouder heeft ook het gezag, en ziet het besluit niet in het portaal. Bepaal of en hoe die het besluit krijgt.',
  },
  'toewijzing: afgekeurd': {
    naam: 'Toewijzing afgekeurd',
    uitleg:
      'De aanbieder keurde het bericht af; het geldt als niet verzonden. Zoek uit wat er mis was, en verstuur de toewijzing daarna opnieuw.',
  },
  'toewijzing: uitgebleven': {
    naam: 'Geen antwoord van de aanbieder',
    uitleg:
      'De aanbieder antwoordde niet binnen drie werkdagen op de toewijzing. Vraag het na, en verstuur haar zo nodig opnieuw.',
  },
  'toewijzing: niet verzonden': {
    naam: 'Toewijzing nog niet verzonden',
    uitleg:
      'Het bericht komt al dagen niet aan. Het systeem blijft het proberen, en deze taak verdwijnt als het lukt. Regel je het buiten het systeem, rond de toewijzing dan zelf af.',
  },
  'toewijzing: gezagsdrager veranderd': {
    naam: 'Toewijzing wacht op het gezag',
    uitleg:
      'De ouder die in het bericht staat, mag nu niet voor dit kind handelen. Het bericht gaat niet weg. Zoek uit wie het gezag heeft. Klopt het weer, dan verstuurt het systeem het bericht zelf en verdwijnt deze taak. Blijft het gezag weg, rond de toewijzing dan zelf af.',
  },
  'toewijzing: bron niet bereikbaar': {
    naam: 'Toewijzing wacht op de gezagsbron',
    uitleg:
      'De gezagsbron antwoordde niet, en zonder antwoord gaat het bericht niet weg. Het systeem probeert het zelf opnieuw. Lukt het, dan verdwijnt deze taak. Kan de hulp niet wachten, regel het dan buiten het systeem en rond de toewijzing zelf af.',
  },
  'toewijzing: contactgegeven beoordelen': {
    naam: 'Contactgegeven van de ouder beoordelen',
    uitleg:
      'De ouder deelt geen adres met het kind, dus er is nog geen bericht. Bepaal welk telefoonnummer nodig en veilig is om te delen, en verstuur de toewijzing daarmee.',
  },
  'toewijzing: niet via het berichtenverkeer': {
    naam: 'Aanbieder zelf laten weten',
    uitleg: 'Deze toewijzing gaat niet als bericht. Laat de aanbieder zelf weten welke hulp is toegekend.',
  },
  'toewijzing: bericht niet geldig': {
    naam: 'Geen geldig bericht',
    uitleg:
      'Bij het bekendmaken was er geen geldig bericht te maken. Verstuur de toewijzing opnieuw; lukt dat niet, dan staat erbij wat er mist.',
  },
  'retourbericht na sluiten': {
    naam: 'Antwoord na het sluiten',
    uitleg:
      'De aanbieder antwoordde nadat het dossier was gesloten. Lees het antwoord bij de toewijzing, en regel zo nodig iets met de aanbieder. Het dossier blijft gesloten.',
  },
};

const afTeSluiten = (taak: Jeugdtaak) => AF_TE_SLUITEN_TAKEN.find((t) => t === taak);
const overDeToewijzing = (taak: Jeugdtaak) => TOEWIJZINGSTAKEN.find((t) => t === taak);
const bijWachtendBericht = (taak: Jeugdtaak) => TAKEN_DIE_VANZELF_VERDWIJNEN.some((t) => t === taak);

/** Wat de consulent aan een taak kan doen: naar het besluit, de toewijzing zelf afronden of de taak afhandelen. */
export function Taakactie({ taak, zaak, onAfloop }: Handelprops & { taak: Jeugdtaak }) {
  const { naam } = JEUGDTAAK[taak];
  const toewijzingstaak = overDeToewijzing(taak);
  const zelf = afTeSluiten(taak);
  if (taak.startsWith('besluit '))
    return <Link href={`${jeugdaanvraagscherm(zaak.id)}/besluit`}>Naar het besluit</Link>;
  if (bijWachtendBericht(taak)) {
    const titel = 'Toewijzing zelf afronden';
    return (
      <Openklapper
        id={KNOP}
        knop={titel}
        formulier={AFRONDFORMULIER}
        mag={zaak.toewijzing?.magZelfAfronden === true}
        onAfloop={onAfloop}
      >
        {(sluiten) => (
          <JeugdAfronden
            zaak={zaak}
            {...sluiten}
            titel={titel}
            gevolg="Het bericht gaat daarna nooit meer naar de aanbieder, ook niet als het gezag weer klopt of de aanbieder weer bereikbaar is. Dit kun je niet terugdraaien."
            // De nieuwste eerst: alleen dat bericht kan nog wachten.
            misschienAangekomen={zaak.toewijzing?.berichten[0]?.uitkomstOnbekendOp != null}
            ja="Ja, zelf afronden"
            stuur={(invoer) => rondToewijzingZelfAf(zaak.id, invoer)}
            tekst={{
              gedaan: 'De toewijzing is afgerond. Het bericht is ingetrokken.',
              nietGedaan: 'De toewijzing is niet afgerond',
            }}
          />
        )}
      </Openklapper>
    );
  }
  if (toewijzingstaak) {
    const titel = `Taak afhandelen: ${naam}`;
    return (
      <Openklapper
        id={KNOP}
        knop="Taak afhandelen"
        naam={titel}
        formulier={AFRONDFORMULIER}
        mag={zaak.stand === 'in behandeling'}
        onAfloop={onAfloop}
      >
        {(sluiten) => (
          <JeugdAfronden
            zaak={zaak}
            {...sluiten}
            titel={titel}
            ja="Taak afhandelen"
            stuur={(invoer) => sluitTaakAf(zaak.id, toewijzingstaak, invoer)}
            tekst={{ gedaan: `De taak "${naam}" is afgehandeld.`, nietGedaan: 'De taak is niet afgehandeld' }}
          />
        )}
      </Openklapper>
    );
  }
  const mag = zaak.stand === 'in behandeling' || zaak.stand === 'gesloten';
  return zelf && mag ? <Afhandelknop taak={zelf} zaak={zaak} onAfloop={onAfloop} /> : null;
}

function Afhandelknop({ taak, zaak, onAfloop }: Handelprops & { taak: NonNullable<ReturnType<typeof afTeSluiten>> }) {
  const { bezig, doe, melding } = useHandeling(zaak.id, onAfloop);
  const { naam } = JEUGDTAAK[taak];
  return (
    <>
      {melding}
      <Button
        purpose="secondary"
        aria-label={`Taak afhandelen: ${naam}`}
        disabled={bezig}
        onClick={() =>
          void doe(() => sluitTaakAf(zaak.id, taak), {
            gedaan: `De taak "${naam}" is afgehandeld.`,
            nietGedaan: 'De taak is niet afgehandeld',
          })
        }
      >
        Taak afhandelen
      </Button>
    </>
  );
}

/** Er is hoogstens één open taak over de toewijzing, dus ook één knop. */
const KNOP = 'toewijzing-afronden';
