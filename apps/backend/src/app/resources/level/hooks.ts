import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';
import { withComputedLabel } from '../../shared/computed-label';

export default withIdAlias(
  'levelId',
  withNextId(
    'level',
    'levelId',
    withComputedLabel({
      table: 'level',
      pkColumn: 'level_id',
      pkField: 'levelId',
      expr: "SELECT t.title || ' · L' || main.number FROM text t WHERE t.text_id = main.text_id",
    }),
  ),
);
