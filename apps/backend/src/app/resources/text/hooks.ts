import { withBlankStrings } from '../../shared/blank-strings';
import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';

// Derived text versions are NOT NULL in the DB but are produced by import/processing, not typed by hand.
const DERIVED = ['textLemmas', 'textScrubbed', 'textEdited', 'apparatus'] as const;

export default withIdAlias(
  'textId',
  withNextId(
    'text',
    'textId',
    // blank derived values (and a blank edition text) would make the edit form invalid → see blank-strings.ts
    withBlankStrings([...DERIVED, 'text'], {
      beforeWrite: async (data, ctx) => {
        if (!data || typeof data !== 'object') return data;
        const d = { ...(data as Record<string, unknown>) };
        // only fill missing values on create, never on update/patch
        if (ctx.op === 'create') for (const k of DERIVED) if (d[k] == null) d[k] = '';
        return d;
      },
    }),
  ),
);
