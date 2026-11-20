import { withBlankStrings } from '../../shared/blank-strings';
import { withIdAlias } from '../../shared/id-alias';

// text / textEdited are NOT NULL but often '' (1,432 selections) → see blank-strings.ts
export default withIdAlias('textSelectionId', withBlankStrings(['text', 'textEdited']));
