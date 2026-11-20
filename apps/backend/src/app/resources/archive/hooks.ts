import { withIdAlias } from '../../shared/id-alias';
import { withNextId } from '../../shared/next-id';

export default withIdAlias('archiveId', withNextId('archive', 'archiveId'));
