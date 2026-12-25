import { Link } from '@nl-design-system-candidate/link-react/css';
import { Paragraph } from '@nl-design-system-candidate/paragraph-react/css';
import { Mededeling } from '@uitvoeringsplatform/design-system/mededeling';

/** De eerste poging kwam aan, en daarna veranderde de inwoner nog iets (409; ADR-0046): zo verdwijnt dat niet ongemerkt. */
export function AlOntvangen({ wat }: { wat: 'melding' | 'aanvraag' }) {
  return (
    <Mededeling soort="fout" rol="alert">
      <Paragraph>
        Uw {wat} was al ontvangen. Wat u daarna heeft veranderd, is niet verwerkt. U vindt uw {wat} bij{' '}
        <Link href="/">mijn zaken</Link>.
      </Paragraph>
    </Mededeling>
  );
}
