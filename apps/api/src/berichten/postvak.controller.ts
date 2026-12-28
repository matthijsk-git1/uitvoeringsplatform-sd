import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { z } from 'zod';
import { alsInwoner } from '../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../authenticatie/decorators.js';
import type { Gebruiker } from '../authenticatie/token-controle.js';
import { InkomensaanvraagNietGevonden } from '../inkomen/application/aanvrager.js';
import { NietBeschikbaar } from '../jeugd/application/kinderen-toetsen.js';
import { GeenInwoner } from '../personen/application/inwoner.js';
import { MeldingNietGevonden } from '../wmo-melding/application/melding-inzien.js';
import { Postvak } from './postvak.js';

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

/** Mag niet en bestaat niet geven in elk domein precies hetzelfde antwoord (JG-I1). */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenInwoner) return new ForbiddenException();
  if (
    fout instanceof MeldingNietGevonden ||
    fout instanceof NietBeschikbaar ||
    fout instanceof InkomensaanvraagNietGevonden
  )
    return new NotFoundException();
  return fout;
}

/** De berichten van de inwoner over alle domeinen (R-021; R-043 van jeugd; R-060 van inkomen; ADR-0031). */
@Controller('portaal/berichten')
export class PostvakController {
  constructor(@Inject(Postvak) private readonly postvak: Postvak) {}

  /** Nieuwste eerst, zonder inhoud; een auditregel per bericht. */
  @Get()
  @Rollen('inwoner')
  async lijst(@HuidigeGebruiker() gebruiker: Gebruiker): ReturnType<Postvak['lijst']> {
    try {
      return await this.postvak.lijst(alsInwoner(gebruiker));
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Eén eigen bericht; niet van jou of onbekend: 404 met een auditregel. */
  @Get(':id')
  @Rollen('inwoner')
  async bericht(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') waarde: unknown): ReturnType<Postvak['inzien']> {
    const id = idSchema.safeParse(waarde);
    if (!id.success) throw new BadRequestException('Ongeldig bericht-ID');
    try {
      return await this.postvak.inzien(alsInwoner(gebruiker), id.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
