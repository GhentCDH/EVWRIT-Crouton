import { childOf } from '../../shared/id-alias';

const h = childOf('textKeywordId', 'textId', { model: 'textKeyword', uniqueWith: ['keywordId'], label: 'keyword' });
export default h;
