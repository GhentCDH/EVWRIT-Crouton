import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';
import { withComputedLabel } from '../../shared/computed-label';
import { qAsFilter } from '../../shared/lookup-hooks';

// Pickers search levels by their text's title ("p.gen" → p.gen.2.1.74 · L1).
export default withIdAlias(
  'levelId',
  withNextId(
    'level',
    'levelId',
    withComputedLabel(
      {
        table: 'level',
        pkColumn: 'level_id',
        pkField: 'levelId',
        expr: "SELECT t.title || ' · L' || main.number FROM text t WHERE t.text_id = main.text_id",
      },
      { beforeFindAll: async (params) => qAsFilter('text.title', params) },
    ),
  ),
);
