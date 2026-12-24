import { createTransport } from 'nodemailer';
import type { Mail, Mailer } from '../../application/kennisgever.js';

// De mail van de kennisgever over SMTP (ADR-0031): lokaal, in CI en in kind naar Mailpit, dat alles opvangt
// en niets doorstuurt. In het cluster met TLS vanaf de eerste byte (geen STARTTLS dat kan worden
// weggelaten), met controle van het certificaat via NODE_EXTRA_CA_CERTS.

export interface SmtpConfiguratie {
  readonly host: string;
  readonly poort: number;
  /** TLS vanaf de verbinding (SMTPS); zonder alleen op 127.0.0.1 of in een testomgeving. */
  readonly tls: boolean;
  readonly afzender: string;
}

export class SmtpMailer implements Mailer {
  readonly #transport;
  readonly #afzender: string;

  constructor(configuratie: SmtpConfiguratie) {
    this.#afzender = configuratie.afzender;
    this.#transport = createTransport({
      host: configuratie.host,
      port: configuratie.poort,
      secure: configuratie.tls,
      // Zonder TLS geen STARTTLS proberen: Mailpit lokaal biedt het niet aan.
      ignoreTLS: !configuratie.tls,
      // Begrensd: een hangende mailserver mag de ronde (en de transactie met het slot) niet ophouden.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
      // Nooit loggen: de log zou het adres bevatten.
      logger: false,
      debug: false,
    });
  }

  async verstuur(mail: Mail): Promise<void> {
    await this.#transport.sendMail({ from: this.#afzender, to: mail.aan, subject: mail.onderwerp, text: mail.tekst });
  }

  sluit(): void {
    this.#transport.close();
  }
}
