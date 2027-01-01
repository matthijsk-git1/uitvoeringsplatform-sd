import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import {
  type BeschikkingMetAanvraag,
  legReactieVast,
  legUitstelVast,
  openReactiebrief,
  vraagReactie,
} from './bff/besluit';
import { voorFormulier } from './besluitweigering';
import { Briefkaart } from './Briefkaart';
import { datum } from './opmaak';
import { Reactiebrieftekst, Reactiekaart, type Reactietaal } from './Reactiekaart';
import { Uitstelformulier } from './Uitstelformulier';

// Eerst laten reageren en uitstel met instemming bij de Wmo (R-089): de gedeelde formulieren met de routes en de woorden van dit domein.

export const WMO_REACTIE: Reactietaal = {
  wie: 'inwoner',
  portaal: 'Mijn Wmo',
  tel: { vragen: 'reactie vragen', vastleggen: 'reactie vastleggen' },
};

export function WmoReactiekaart({
  melding,
  beschikking: b,
  onVeranderd,
}: {
  melding: string;
  beschikking: BeschikkingMetAanvraag;
  onVeranderd: (tekst: string) => Promise<void>;
}) {
  return (
    <Reactiekaart
      taal={WMO_REACTIE}
      verzoeken={b.reactieverzoeken}
      // Ligt de afwijzing bij de toetser of de besluitvormer, dan is het vragen voorbij.
      magVragen={
        b.concept?.afwijzing?.steuntOpAfwijkendeGegevens === true &&
        b.stand !== 'wacht op toets' &&
        b.stand !== 'wacht op vaststellen'
      }
      einddatum={b.aanvraag.beslistermijn.einddatum}
      hoe={
        b.kanaal === 'portaal'
          ? 'De vraag komt als bericht in Mijn Wmo.'
          : 'De inwoner krijgt de vraag per post: je drukt de brief daarna af.'
      }
      vraag={async (invoer) => voorFormulier(await vraagReactie(melding, invoer), 'De vraag is niet gesteld')}
      legVast={async (invoer) => voorFormulier(await legReactieVast(melding, invoer), 'De reactie is niet vastgelegd')}
      onVeranderd={onVeranderd}
      brief={
        <Briefkaart
          titel="Vraag afdrukken"
          wie="inwoner"
          uitleg={
            <Paragraph>
              De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de vraag om een reactie daarom per post.
            </Paragraph>
          }
          openen={async () => {
            const uitkomst = voorFormulier(await openReactiebrief(melding), 'De brief is niet geopend');
            return 'gelukt' in uitkomst ? { brief: uitkomst.gelukt } : { fout: uitkomst.tekst };
          }}
        >
          {(brief, kopId) => (
            <Reactiebrieftekst
              brief={brief}
              kopId={kopId}
              onderwerp={`Het gaat om uw aanvraag van ${datum(brief.aanvraagdatum)} voor ${brief.voorziening.naam}.`}
            />
          )}
        </Briefkaart>
      }
    />
  );
}

export const WmoUitstelformulier = ({
  melding,
  einddatum,
  onVeranderd,
}: {
  melding: string;
  einddatum: string | null;
  onVeranderd: (tekst: string) => Promise<void>;
}) => (
  <Uitstelformulier
    wie="inwoner"
    einddatum={einddatum}
    vastleggen={async (invoer) =>
      voorFormulier(await legUitstelVast(melding, invoer), 'Het uitstel is niet vastgelegd')
    }
    onVeranderd={onVeranderd}
  />
);
