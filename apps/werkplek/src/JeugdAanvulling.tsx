import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { AanvullingVragen, Aanvulbrieftekst, Aanvulkaart } from './Aanvulkaart';
import {
  type JeugdbesluitVoorbereiden,
  legJeugdstukVast,
  openJeugdaanvulbrief,
  vraagJeugdaanvulling,
} from './bff/jeugdbesluit';
import { Briefkaart } from './Briefkaart';
import { JEUGD_REACTIE, voorFormulier } from './JeugdReactie';
import { datum } from './opmaak';
import type { Reactietaal } from './Reactiekaart';

// Om een aanvulling vragen bij Jeugd (R-094 van jeugd): de gedeelde formulieren met de routes en de woorden van dit domein. Een vraag stellen en een
// brief openen toetst het gezag opnieuw (R-039).

export const JEUGD_AANVULLING: Reactietaal = {
  ...JEUGD_REACTIE,
  tel: { vragen: 'jeugdaanvulling vragen', vastleggen: 'jeugdaanvulling vastleggen' },
};

interface Props {
  besluit: JeugdbesluitVoorbereiden;
  onVeranderd: (tekst: string) => Promise<void>;
}

/** Kan één keer per aanvraag, of opnieuw als de brief nooit openging; en niet als het besluit al bij een ander ligt. */
export const magOmJeugdaanvullingVragen = ({ aanvulling, stand }: JeugdbesluitVoorbereiden): boolean =>
  (aanvulling === null || aanvulling.opnieuw) && stand !== 'wacht op vaststellen';

export const JeugdaanvullingVragen = ({ besluit: b, onVeranderd }: Props) => (
  <AanvullingVragen
    taal={JEUGD_AANVULLING}
    hoe="De vraag komt als bericht in het portaal. Stemde de ouder daar niet mee in, of is het kind op die dag twaalf of ouder, dan druk je daarna een brief af. De vraag telt dan vanaf de dag waarop je de brief opent."
    vraag={(invoer) => voorFormulier(vraagJeugdaanvulling(b.aanvraag, invoer), 'De vraag is niet gesteld')}
    onVeranderd={onVeranderd}
  />
);

export function JeugdAanvulkaart({
  besluit: b,
  aanvulling,
  onVeranderd,
  herlaad,
}: Props & {
  aanvulling: NonNullable<JeugdbesluitVoorbereiden['aanvulling']>;
  /** Haalt de stand opnieuw op, zonder melding. */
  herlaad: () => Promise<unknown>;
}) {
  return (
    <Aanvulkaart
      taal={JEUGD_AANVULLING}
      aanvulling={aanvulling}
      staatStil={b.beslissing.staatStil}
      aangeboden={b.stand === 'wacht op vaststellen'}
      legVast={(invoer) => voorFormulier(legJeugdstukVast(b.aanvraag, invoer), 'Dit is niet vastgelegd')}
      onVeranderd={onVeranderd}
      brief={
        <Briefkaart
          id="aanvulbrief"
          titel="Vraag om aanvulling afdrukken"
          wie="ouder"
          uitleg={
            <Paragraph>
              De ouder krijgt de vraag om een aanvulling per post. Bij het openen vraagt het systeem de gezagsbron
              opnieuw of de ouder nu het gezag heeft. De vraag telt vanaf de dag waarop je de brief voor het eerst
              opent. Verstuur haar daarom nog dezelfde dag.
            </Paragraph>
          }
          openen={async () => {
            const uitkomst = await voorFormulier(openJeugdaanvulbrief(b.aanvraag), 'De brief is niet geopend');
            if (!('gelukt' in uitkomst)) return { fout: uitkomst.tekst };
            // Vanaf nu telt de vraag, en staat de beslistermijn stil.
            if (!aanvulling.verstuurd) void herlaad();
            return { brief: uitkomst.gelukt };
          }}
        >
          {(brief, kopId) => (
            <Aanvulbrieftekst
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
