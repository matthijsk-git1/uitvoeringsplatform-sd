import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import type { Afwijzingtaal } from './Afwijzingvelden';
import {
  type JeugdbesluitVoorbereiden,
  legJeugdreactieVast,
  legJeugduitstelVast,
  openJeugdreactiebrief,
  vraagJeugdreactie,
} from './bff/jeugdbesluit';
import type { Jeugdhandeling } from './bff/jeugdhandeling';
import type { Formulieruitkomst } from './besluitweigering';
import { Briefkaart } from './Briefkaart';
import { waaromNietVaststellen, weigering } from './jeugdeisen';
import { datum } from './opmaak';
import { Reactiebrieftekst, Reactiekaart, type Reactietaal } from './Reactiekaart';
import { Uitstelformulier } from './Uitstelformulier';

// Afwijzen, eerst laten reageren en uitstel met instemming bij Jeugd (R-093 en R-094 van jeugd): de gedeelde formulieren met de routes en de woorden
// van dit domein. Een vraag stellen en een brief openen toetst het gezag opnieuw (R-039).

export const JEUGD_AFWIJZING: Afwijzingtaal = {
  wie: 'ouder',
  wet: 'Jeugdwet',
  naam: {
    'eigen mogelijkheden': 'Het gezin kan het zelf of met anderen oplossen',
    'andere wet': 'Het kind kan hulp krijgen op grond van een andere wet',
    'andere gemeente': 'Het kind heeft zijn woonplaats in een andere gemeente',
    'werkt niet mee': 'Het gezin werkt niet mee aan het onderzoek',
  },
  uitleg: {
    'eigen mogelijkheden':
      'Alleen als de verordening uitwerkt wat eigen mogelijkheden zijn en hoe de gemeente ze weegt. Dat toetst het systeem niet. Schrijf in de motivering wat het gezin zelf kan en waarom dat genoeg is.',
    'andere wet':
      'Zoals de Wet langdurige zorg of de Zorgverzekeringswet. Het geldt niet voor begeleiding uit de Wmo 2015, niet als er meer oorzaken zijn en de hulp ook onder de Jeugdwet kan (lid 2), en niet voor hulp bij een kinderbeschermingsmaatregel, gesloten jeugdhulp of een strafrechtelijke beslissing (lid 3).',
    'andere gemeente': 'Alleen als je bij Woonplaats van het kind vastlegde dat het in een andere gemeente woont.',
    'werkt niet mee':
      'Alleen als je daardoor niet kunt vaststellen welke hulp nodig is. De beoordeling hoeft dan niet volledig te zijn. Leg vast wat je vroeg en wanneer.',
  },
  kanNiet: {
    'eigen mogelijkheden':
      'Dat het gezin het zelf of met anderen kan oplossen, is hier nog geen grond: de gemeente vulde het artikel uit haar verordening daarover niet in (Jeugdwet, art. 2.9).',
  },
};

export const JEUGD_REACTIE: Reactietaal = {
  wie: 'ouder',
  portaal: 'het portaal',
  tel: { vragen: 'jeugdreactie vragen', vastleggen: 'jeugdreactie vastleggen' },
};

/** Een handeling van Jeugd zoals een gedeeld formulier haar leest. `nietGedaan` is een zin zonder punt. */
export async function voorFormulier<T>(
  werk: Promise<Jeugdhandeling<T>>,
  nietGedaan: string,
): Promise<Formulieruitkomst<T>> {
  const uitkomst = await werk.catch(() => undefined);
  if (uitkomst === undefined) return { reden: '', tekst: `${nietGedaan}. Probeer het opnieuw.` };
  if (uitkomst.soort === 'gedaan') return { gelukt: uitkomst.antwoord };
  if (uitkomst.soort === 'ongeldig')
    return { reden: uitkomst.reden, tekst: `${nietGedaan}. ${waaromNietVaststellen(uitkomst.reden)}` };
  return { reden: '', tekst: weigering(uitkomst, nietGedaan) };
}

interface Props {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (tekst: string) => Promise<void>;
}

export function JeugdReactiekaart({
  besluit: b,
  onVeranderd,
  herlaad,
}: Props & {
  /** Haalt de stand opnieuw op, zonder melding. */
  herlaad: () => Promise<unknown>;
}) {
  return (
    <Reactiekaart
      taal={JEUGD_REACTIE}
      verzoeken={b.reactieverzoeken}
      // Ligt de afwijzing bij de besluitvormer, dan is het vragen voorbij.
      magVragen={b.afwijzing?.steuntOpAfwijkendeGegevens === true && b.stand !== 'wacht op vaststellen'}
      einddatum={b.beslissing.einddatum}
      hoe="De vraag komt als bericht in het portaal. Stemde de ouder daar niet mee in, of is het kind op die dag twaalf of ouder, dan druk je daarna een brief af."
      vraag={(invoer) => voorFormulier(vraagJeugdreactie(b.aanvraag, invoer), 'De vraag is niet gesteld')}
      legVast={(invoer) => voorFormulier(legJeugdreactieVast(b.aanvraag, invoer), 'De reactie is niet vastgelegd')}
      onVeranderd={onVeranderd}
      brief={
        <Briefkaart
          titel="Vraag afdrukken"
          wie="ouder"
          uitleg={
            <Paragraph>
              De ouder krijgt de vraag om een reactie per post. Bij het openen vraagt het systeem de gezagsbron opnieuw
              of de ouder nu het gezag heeft. Pas als de brief is geopend, telt de vraag.
            </Paragraph>
          }
          openen={async () => {
            const uitkomst = await voorFormulier(openJeugdreactiebrief(b.aanvraag), 'De brief is niet geopend');
            if (!('gelukt' in uitkomst)) return { fout: uitkomst.tekst };
            // Vanaf nu telt de vraag: dan klopt wat er bij "Eerst nodig" staat niet meer.
            if (b.eerstReageren === 'reactiebrief nog niet geopend') void herlaad();
            return { brief: uitkomst.gelukt };
          }}
        >
          {(brief, kopId) => (
            <Reactiebrieftekst
              brief={brief}
              kopId={kopId}
              onderwerp={`Het gaat om uw aanvraag van ${datum(brief.aanvraagdatum)} voor ${brief.voorziening} voor ${brief.kind}.`}
            />
          )}
        </Briefkaart>
      }
    />
  );
}

export const JeugdUitstelformulier = ({ besluit: b, onVeranderd }: Props) => (
  <Uitstelformulier
    wie="ouder"
    einddatum={b.beslissing.einddatum}
    vastleggen={(invoer) => voorFormulier(legJeugduitstelVast(b.aanvraag, invoer), 'Het uitstel is niet vastgelegd')}
    onVeranderd={onVeranderd}
  />
);
