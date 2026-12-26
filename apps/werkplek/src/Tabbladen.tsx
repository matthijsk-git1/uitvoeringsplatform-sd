import { Link } from '@nl-design-system-candidate/link-react/css';
import './tabbladen.css';

// Een rij tabbladen: de onderdelen van een zaak (`./Zaakkop.tsx`) of de lijsten van een werkvoorraad. Elk tabblad is een gewone link naar
// een eigen adres, en opent dus pas gegevens als je het kiest.

export interface Tabblad {
  naam: string;
  href: string;
  huidig: boolean;
}

export function Tabbladen({ label, tabbladen }: { label: string; tabbladen: readonly Tabblad[] }) {
  return (
    <nav className="tabbladen" aria-label={label}>
      <ul>
        {tabbladen.map(({ naam, href, huidig }) => (
          <li key={naam}>
            <Link href={href} {...(huidig ? { 'aria-current': 'page' as const } : {})}>
              {naam}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
