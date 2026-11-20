import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';

export default withIdAlias('textId', withNextId('text', 'textId'));
