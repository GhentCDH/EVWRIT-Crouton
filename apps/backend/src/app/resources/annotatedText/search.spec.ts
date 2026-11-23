import { test } from 'node:test';
import assert from 'node:assert/strict';
import { titleSearchWhere } from './search';
import repository from './repository';

test('title search and existing filters intersect without losing colons or Unicode', () => {
  assert.deepEqual(titleSearchWhere('  BGU  ', ['title:α%3Aβ:contains', 'title:199:contains']), {
    AND: [
      { title: { contains: 'BGU', mode: 'insensitive' } },
      { title: { contains: 'α:β', mode: 'insensitive' } },
      { title: { contains: '199', mode: 'insensitive' } },
    ],
  });
});

test('blank searches impose no condition; literal percent signs do not crash', () => {
  assert.deepEqual(titleSearchWhere('  ', undefined), {});
  assert.deepEqual(titleSearchWhere(undefined, ['title::contains', 'other:x:contains']), {});
  assert.deepEqual(titleSearchWhere('100%', 'title:100%:contains'), {
    AND: [{ title: { contains: '100%', mode: 'insensitive' } }],
  });
});

test('repository uses context q for both page rows and total, including zero results', async () => {
  const fixtures = [
    { textId: 1, title: 'bgu.1.199r', tmId: 11 },
    { textId: 2, title: 'bgu.1.199v', tmId: 12 },
    { textId: 3, title: 'other', tmId: null },
  ];
  type Where = ReturnType<typeof titleSearchWhere>;
  const matching = (where: Where) => fixtures.filter((row) =>
    (where.AND ?? []).every(({ title }) => row.title.toLowerCase().includes(title.contains.toLowerCase())));
  let listWhere: Where | undefined;
  let countWhere: Where | undefined;
  const prisma = {
    text: {
      findMany: async ({ where, skip, take }: { where: Where; skip: number; take: number }) => {
        listWhere = where;
        return matching(where).slice(skip, skip + take);
      },
      count: async ({ where }: { where: Where }) => { countWhere = where; return matching(where).length; },
    },
    $queryRawUnsafe: async () => [],
  };
  assert.ok(repository.findAll);
  const findAll = repository.findAll;
  type Context = Parameters<typeof findAll>[1];
  type Params = Parameters<typeof findAll>[0];
  for (const scenario of [
    { q: 'BGU', offset: 0, expectedIds: [1], count: 2 },
    { q: 'BGU', offset: 1, expectedIds: [2], count: 2 },
    { q: 'BGU', filter: ['title:199r:contains'], offset: 0, expectedIds: [1], count: 1 },
    { q: 'missing', offset: 0, expectedIds: [], count: 0 },
    { q: '', offset: 0, expectedIds: [1], count: 3 },
  ]) {
    const result = await findAll(
      { pageSize: 1, sort: 'id', sortDir: 'asc', filter: scenario.filter } as Params,
      { prisma, q: scenario.q, offset: scenario.offset } as unknown as Context,
    );
    assert.deepEqual(result.data.map((row) => row.id), scenario.expectedIds);
    assert.equal(result.count, scenario.count);
    assert.equal(listWhere, countWhere, 'list and count must share the same predicate');
  }
});
