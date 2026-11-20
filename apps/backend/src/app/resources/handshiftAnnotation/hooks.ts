import { BadRequestException } from '@nestjs/common';
import { withIdAlias } from '../../shared/id-alias';
import { withIncludedLabels } from '../../shared/included-labels';

// Hand-written (was generated): the scribe (attestation) of a hand must be attested in the same text.
const ATTESTATION_LABEL = {
  rel: 'attestation', table: 'attestation', pkColumn: 'attestation_id', pkField: 'attestationId',
  expr: "coalesce((SELECT p.name FROM ancient_person p WHERE p.ancient_person_id = main.ancient_person_id), '?')"
    + " || coalesce(' · ' || (SELECT string_agg(r.name, ', ') FROM attestation__role ar JOIN role r ON r.role_id = ar.role_id WHERE ar.attestation_id = main.attestation_id), '')"
    + " || coalesce(' · ' || (SELECT t.title || ' L' || l.number FROM level l JOIN text t ON t.text_id = l.text_id WHERE l.level_id = main.level_id), '')",
};

export default withIdAlias('handshiftAnnotationId', withIncludedLabels([ATTESTATION_LABEL], {
  beforeWrite: async (data, ctx) => {
    const d = data as Record<string, unknown>;
    if (!d || d.attestationId == null) return data;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const prisma = ctx.prisma as any;
    const att = await prisma.attestation.findUnique({ where: { attestationId: Number(d.attestationId) }, include: { level: true } });
    let selId = d.textSelectionId as number | undefined;
    if (selId == null && ctx.id != null) {
      selId = (await prisma.handshiftAnnotation.findUnique({ where: { handshiftAnnotationId: Number(ctx.id) } }))?.textSelectionId;
    }
    const sel = selId != null ? await prisma.textSelection.findUnique({ where: { textSelectionId: Number(selId) } }) : null;
    if (att && sel && att.level?.textId !== sel.textId) {
      throw new BadRequestException(`The scribe must be attested in the same text (attestation ${att.attestationId} belongs to text ${att.level?.textId}, this hand to text ${sel.textId}).`);
    }
    return data;
  },
}));
