import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, kstYear, seasonBounds, renderCard } from './update-player-statistics.mjs';
const contribution = (id, visibility, totalCount) => ({ repository: { id, visibility }, contributions: { totalCount } });
test('Public-only counts and distinct repository union', () => {
  const stats = summarize({
    commitContributionsByRepository: [contribution('a','PUBLIC',8),contribution('b','PUBLIC',2),contribution('private','PRIVATE',100),contribution('internal','INTERNAL',30)],
    pullRequestContributionsByRepository: [contribution('a','PUBLIC',3)],
    issueContributionsByRepository: [contribution('c','PUBLIC',1)],
    pullRequestReviewContributionsByRepository: [contribution('b','PUBLIC',2)],
  });
  assert.deepEqual(stats,{ commits:10,pullRequests:3,issues:1,reviews:2,contributions:16,repositories:3 });
});
test('KST season rollover', () => {
  assert.equal(kstYear(new Date('2026-12-31T14:59:59Z')),2026);
  assert.equal(kstYear(new Date('2026-12-31T15:00:00Z')),2027);
  assert.deepEqual(seasonBounds(2026,new Date('2027-01-01T00:00:00Z')),{from:'2025-12-31T15:00:00.000Z',to:'2026-12-31T14:59:59.999Z'});
});
test('Empty and historical card states', () => {
  assert.match(renderCard({},2026), /AWAITING FIRST UPDATE/);
  const stats={commits:10,pullRequests:3,issues:1,reviews:2,contributions:16,repositories:3};
  const svg=renderCard({2026:stats,2027:stats},2027);
  assert.match(svg, />2026<\/text>/); assert.match(svg, />2027<\/text>/); assert.match(svg, />16<\/text>/); assert.match(svg, /height="227"/);
});
