import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';

// Derived text versions are NOT NULL in the DB but are produced by import/processing, not typed by hand.
const DERIVED = ['textLemmas', 'textScrubbed', 'textEdited', 'apparatus'] as const;

export default withIdAlias(
  'textId',
  withNextId('text', 'textId', {
    beforeWrite: async (data, ctx) => {
      if (!data || typeof data !== 'object') return data;
      const d = { ...(data as Record<string, unknown>) };
      for (const k of DERIVED) {
        const v = d[k];
        if (ctx.op === 'create' && v == null) d[k] = ''; // only fill missing values on create, never on update/patch
        else if (typeof v === 'string' && v.trim() === '') d[k] = ''; // the ' ' form default
      }
      return d;
    },
  }),
);
