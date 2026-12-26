import { Button } from '@nl-design-system-candidate/button-react';
import '@nl-design-system-candidate/button-css/button.css';
import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Kaart } from '@uitvoeringsplatform/design-system/kaart';
import { useState } from 'react';
import { AF_TE_SLUITEN_TAKEN, type Jeugdtaak, TAKEN_DIE_VANZELF_VERDWIJNEN, TOEWIJZINGSTAKEN } from './bff/jeugd';
import { rondToewijzingZelfAf, sluitTaakAf } from './bff/jeugdhandeling';
import { useFocusNa } from './focus-na';
import { AFRONDFORMULIER, JeugdAfronden } from './JeugdAfronden';
import { type Handelprops, useHandeling } from './Jeugdhandeling';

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
      'De gemeente wijzigde na het aanbieden wie het besluit ondertekent, of de aanbieder of het product stopt vóór de ingangsdatum. Het besluit wacht daardoor niet meer op vaststellen. Controleer het concept en bied het opnieuw aan.',
  },
  'besluit versturen': {
    naam: 'Besluit versturen',
    uitleg:
      'Het besluit is vastgesteld en gaat per post naar de ouder. Druk de brief af, en leg vast wanneer hij is verstuurd. Pas dan is het besluit bekendgemaakt.',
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

export function JeugdTaken({ zaak, onAfloop }: Handelprops) {
  const { bezig, doe, melding } = useHandeling(zaak.id, onAfloop);
  if (zaak.taken.length === 0) return null;
  return (
    <Kaart variant="overzicht" titel="Taken">
      {melding}
      {zaak.taken.map((taak) => {
        const { naam, uitleg } = JEUGDTAAK[taak];
        const zelf = afTeSluiten(taak);
        const toewijzingstaak = overDeToewijzing(taak);
        return (
          <div key={taak}>
            <Paragraph>
              <strong>{naam}.</strong> {uitleg}
            </Paragraph>
            {taak.startsWith('besluit ') && (
              <Paragraph>
                <Link href={`/jeugd/aanvragen/${encodeURIComponent(zaak.id)}/besluit`}>Naar het besluit</Link>
              </Paragraph>
            )}
            {bijWachtendBericht(taak) && zaak.toewijzing?.magZelfAfronden && (
              <MetUitkomst
                zaak={zaak}
                onAfloop={onAfloop}
                titel="Toewijzing zelf afronden"
                gevolg="Het bericht gaat daarna nooit meer naar de aanbieder, ook niet als het gezag weer klopt of de aanbieder weer bereikbaar is. Dit kun je niet terugdraaien."
                // De nieuwste eerst: alleen dat bericht kan nog wachten.
                misschienAangekomen={zaak.toewijzing.berichten[0]?.uitkomstOnbekendOp != null}
                ja="Ja, zelf afronden"
                stuur={(invoer) => rondToewijzingZelfAf(zaak.id, invoer)}
                tekst={{
                  gedaan: 'De toewijzing is afgerond. Het bericht is ingetrokken.',
                  nietGedaan: 'De toewijzing is niet afgerond',
                }}
              />
            )}
            {toewijzingstaak && zaak.stand === 'in behandeling' && (
              <MetUitkomst
                zaak={zaak}
                onAfloop={onAfloop}
                knop="Taak afhandelen"
                titel={`Taak afhandelen: ${naam}`}
                ja="Taak afhandelen"
                stuur={(invoer) => sluitTaakAf(zaak.id, toewijzingstaak, invoer)}
                tekst={{
                  gedaan: `De taak "${naam}" is afgehandeld.`,
                  nietGedaan: 'De taak is niet afgehandeld',
                }}
              />
            )}
            {zelf && !toewijzingstaak && (zaak.stand === 'in behandeling' || zaak.stand === 'gesloten') && (
              <Button
                purpose="secondary"
                aria-label={`Taak afhandelen: ${naam}`}
                disabled={bezig}
                onClick={() =>
                  void doe(() => sluitTaakAf(zaak.id, zelf), {
                    gedaan: `De taak "${naam}" is afgehandeld.`,
                    nietGedaan: 'De taak is niet afgehandeld',
                  })
                }
              >
                Taak afhandelen
              </Button>
            )}
          </div>
        );
      })}
    </Kaart>
  );
}

const KNOP = 'toewijzing-afronden';

/** Een knop die het formulier over de uitkomst opent; er is hoogstens één open taak over de toewijzing. */
function MetUitkomst({
  knop,
  ...formulier
}: Omit<Parameters<typeof JeugdAfronden>[0], 'onAnnuleren'> & {
  /** Wat er op de knop staat; leeg: de titel. */
  knop?: string;
}) {
  const [open, zetOpen] = useState(false);
  const focusNa = useFocusNa();
  if (open) {
    return (
      <JeugdAfronden
        {...formulier}
        onAfloop={(bericht) => {
          zetOpen(false);
          formulier.onAfloop(bericht);
        }}
        onAnnuleren={() => {
          zetOpen(false);
          focusNa(KNOP);
        }}
      />
    );
  }
  return (
    <Button
      id={KNOP}
      purpose="secondary"
      aria-label={formulier.titel}
      onClick={() => {
        zetOpen(true);
        focusNa(AFRONDFORMULIER);
      }}
    >
      {knop ?? formulier.titel}
    </Button>
  );
}
