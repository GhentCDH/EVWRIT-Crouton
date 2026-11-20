import { childOf } from '../../shared/id-alias';

export default childOf('textProjectId', 'textId', { model: 'textProject', uniqueWith: ['projectId'], label: 'project' });
