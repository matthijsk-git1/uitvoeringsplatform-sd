import { Link } from '@nl-design-system-candidate/link-react/css';
import type { Bijstandsdocument } from './bff/inkomen';
import { bestandInWoorden, dagVan } from './documentweergave';
import { DOCUMENTTEKST } from './opmaak-bijstand';

/** De stukken bij een aanvraag voor bijzondere bijstand (R-072 van inkomen); `adres` is dat van de rol die ze opent. */
export const Documentenlijst = ({
  documenten,
  adres,
}: {
  documenten: readonly Bijstandsdocument[];
  adres: (document: string) => string;
}) => (
  <>
    <p className="uitvoeringsplatform-uitleg">
      Een document opent niet in de werkplek: de browser slaat het op. Elke keer ophalen komt in de audittrail.
    </p>
    <ul className="zaak__links">
      {documenten.map((d) => (
        <li key={d.id}>
          <Link href={adres(d.id)} download>
            {DOCUMENTTEKST[d.soort]}
          </Link>
          <span>
            Ontvangen op {dagVan(d.toegevoegdOp)}. {bestandInWoorden(d)}.
          </span>
        </li>
      ))}
    </ul>
  </>
);
