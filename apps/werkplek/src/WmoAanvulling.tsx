import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { type GetoondeAanvulling, AanvullingVragen, Aanvulbrieftekst, Aanvulkaart } from './Aanvulkaart';
import { type BeschikkingMetAanvraag, legStukVast, openAanvulbrief, vraagAanvulling } from './bff/besluit';
import { voorFormulier } from './besluitweigering';
import { Briefkaart } from './Briefkaart';
import { datum } from './opmaak';
import type { Reactietaal } from './Reactiekaart';
import { WMO_REACTIE } from './WmoReactie';

// Om een aanvulling vragen bij de Wmo (R-090): de gedeelde formulieren met de routes en de woorden van dit domein.

export const WMO_AANVULLING: Reactietaal = {
  ...WMO_REACTIE,
  tel: { vragen: 'aanvulling vragen', vastleggen: 'aanvulling vastleggen' },
};

interface Props {
  melding: string;
  beschikking: BeschikkingMetAanvraag;
  onVeranderd: (tekst: string) => Promise<void>;
}

/** Ligt het besluit bij de toetser of de besluitvormer? */
export const isAangeboden = ({ stand }: BeschikkingMetAanvraag): boolean =>
  stand === 'wacht op toets' || stand === 'wacht op vaststellen';

/** Kan één keer per aanvraag, en niet als het besluit al bij een ander ligt. */
export const magOmAanvullingVragen = (b: BeschikkingMetAanvraag): boolean => b.aanvulling === null && !isAangeboden(b);

export const WmoAanvullingVragen = ({ melding, beschikking: b, onVeranderd }: Props) => (
  <AanvullingVragen
    taal={WMO_AANVULLING}
    hoe={
      b.kanaal === 'portaal'
        ? 'De vraag komt als bericht in Mijn Wmo.'
        : 'De inwoner krijgt de vraag per post: je drukt de brief daarna af.'
    }
    vraag={async (invoer) => voorFormulier(await vraagAanvulling(melding, invoer), 'De vraag is niet gesteld')}
    onVeranderd={onVeranderd}
  />
);

export function WmoAanvulkaart({
  melding,
  beschikking: b,
  aanvulling,
  onVeranderd,
}: Props & { aanvulling: GetoondeAanvulling }) {
  return (
    <Aanvulkaart
      taal={WMO_AANVULLING}
      aanvulling={aanvulling}
      staatStil={b.aanvraag.beslistermijn.staatStil}
      aangeboden={isAangeboden(b)}
      legVast={async (invoer) => voorFormulier(await legStukVast(melding, invoer), 'Dit is niet vastgelegd')}
      onVeranderd={onVeranderd}
      brief={
        <Briefkaart
          id="aanvulbrief"
          titel="Vraag om aanvulling afdrukken"
          wie="inwoner"
          uitleg={
            <Paragraph>
              De inwoner stemde niet in met berichten via Mijn Wmo en krijgt de vraag om een aanvulling daarom per post.
            </Paragraph>
          }
          openen={async () => {
            const uitkomst = voorFormulier(await openAanvulbrief(melding), 'De brief is niet geopend');
            return 'gelukt' in uitkomst ? { brief: uitkomst.gelukt } : { fout: uitkomst.tekst };
          }}
        >
          {(brief, kopId) => (
            <Aanvulbrieftekst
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
