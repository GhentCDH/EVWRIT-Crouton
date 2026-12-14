import { withIdAlias } from '../../shared/id-alias';

// Second view on the `text` model (issue #17): only the materiality columns are in resource.json, so crouton's
// update schema (picked by column) writes just those; the text's other fields are left alone. No create/delete.
// The id alias is needed for the material/form/… sub-tables (CROUTON-ISSUES #2).
export default withIdAlias('textId');
