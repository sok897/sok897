import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const START_YEAR = 2026;
const MAX_REPOS = 100;
const KST_OFFSET = 9 * 60 * 60 * 1000;
const FIELDS = {
  commits: 'commitContributionsByRepository',
  pullRequests: 'pullRequestContributionsByRepository',
  issues: 'issueContributionsByRepository',
  reviews: 'pullRequestReviewContributionsByRepository',
};
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const dataPath = resolve(ROOT, 'data/seasons.json');
const svgPath = resolve(ROOT, 'assets/player-statistics.svg');

const QUERY = `query ($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) { contributionsCollection(from: $from, to: $to) {
    ${Object.values(FIELDS).map(field => `${field}(maxRepositories: 100) {
      repository { id visibility }
      contributions(first: 1) { totalCount }
    }`).join('')}
  } }
}`;

export function kstYear(now = new Date()) {
  return new Date(now.getTime() + KST_OFFSET).getUTCFullYear();
}
export function seasonBounds(year, now = new Date()) {
  const from = new Date(Date.UTC(year, 0, 1) - KST_OFFSET);
  const end = new Date(Date.UTC(year + 1, 0, 1) - KST_OFFSET - 1);
  const to = new Date(Math.min(end.getTime(), now.getTime()));
  if (to < from) throw new Error('Season is in the future.');
  return { from: from.toISOString(), to: to.toISOString() };
}
export function summarize(collection) {
  const totals = { commits: 0, pullRequests: 0, issues: 0, reviews: 0 };
  const repositories = new Set();
  for (const [metric, field] of Object.entries(FIELDS)) {
    const rows = collection[field];
    if (!Array.isArray(rows)) throw new Error('Missing contribution data: ' + field);
    if (rows.length >= MAX_REPOS) throw new Error('Repository limit reached: ' + field);
    for (const row of rows) {
      if (row.repository?.visibility !== 'PUBLIC') continue;
      const n = row.contributions?.totalCount;
      if (!Number.isSafeInteger(n) || n < 0 || !row.repository.id) throw new Error('Invalid public record.');
      totals[metric] += n;
      if (n > 0) repositories.add(row.repository.id);
    }
  }
  return { ...totals, contributions: Object.values(totals).reduce((sum,count) => sum + count, 0), repositories: repositories.size };
}
async function fetchSeason(year, now, token, login) {
  const {from,to} = seasonBounds(year,now);
  const response = await fetch('https://api.github.com/graphql', {
    method:'POST', headers:{ Authorization:'Bearer ' + token, 'Content-Type':'application/json', 'User-Agent':'sok897-player-statistics' },
    body:JSON.stringify({query:QUERY,variables:{login,from,to}}), signal:AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error('GitHub API HTTP ' + response.status);
  const result = await response.json();
  if (result.errors?.length) throw new Error('GitHub GraphQL error: ' + result.errors.map(e => e.message).join('; '));
  if (!result.data?.user?.contributionsCollection) throw new Error('User not accessible.');
  return summarize(result.data.user.contributionsCollection);
}

const labels = ['SEASON','CON','CMT','PR','ISS','REP'];
const xs = [91,225,346,467,588,709];
const format = n => n === undefined ? '—' : Number(n).toLocaleString('en-US');
const getRow = (year,stats) => [String(year),format(stats?.contributions),format(stats?.commits),format(stats?.pullRequests),format(stats?.issues),format(stats?.repositories)];
export function renderCard(seasons, year) {
  const previousYears = Object.keys(seasons).map(Number).filter(y => y < year).sort((a,b)=>b-a).slice(0,3);
  const height = 193 + previousYears.length * 34;
  const ink = '#273d30', brass = '#bfa477', paper = '#e7dbbc', dark = '#172a20';
  const current = seasons[year];
  const row = getRow(year,current);
  const cells = (values,y,fill,size,weight) => values.map((v,i) => {
    const fontSize = Math.min(size,108 / Math.max(v.length,1)*1.5);
    return `<text x="${xs[i]}" y="${y}" font-size="${fontSize}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${v}</text>`;
  }).join('');
  const pastRows = previousYears.map((prior,i) => {
    const y=165+i*34;
    return `<path d="M36 ${y-14}H764" stroke="#a8946f" stroke-opacity=".55"/>${cells(getRow(prior,seasons[prior]),y,ink,20,500)}`;
  }).join('');
  const footerY=height-16;
  const description = current ? `Season ${year}, ${current.contributions} counted public activities, ${current.commits} commits, ${current.pullRequests} pull requests, ${current.issues} issues, ${current.repositories} repositories.` : `Season ${year}. Awaiting first update; no values have been estimated.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${height}" viewBox="0 0 800 ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Player Statistics</title><desc id="desc">${description}</desc>
  <defs><pattern id="paper-grain" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 1H6 M0 4H6" stroke="#79684b" stroke-width=".3" opacity=".10"/></pattern></defs>
  <rect x="1" y="1" width="798" height="${height-2}" rx="6" fill="${paper}" stroke="${brass}" stroke-width="2"/>
  <rect x="9" y="9" width="782" height="${height-18}" rx="3" fill="url(#paper-grain)" stroke="#89764e" stroke-width="1"/>
  <path d="M10 10H790V59H10Z" fill="${dark}"/>
  <path d="M25 52H775" stroke="${brass}" stroke-opacity=".62"/>
  <g font-family="Arial, Helvetica, sans-serif">
    <g transform="translate(46 33) scale(.77)" stroke="#d7c49b" stroke-width="1.8" fill="none"><circle r="17"/><path d="M-11 -12Q-5 -4 -11 12 M11 -12Q5 -4 11 12"/><path d="M-12 -8l4 1 M-12 0l4 0 M-12 8l4 -1 M12 -8l-4 1 M12 0l-4 0 M12 8l-4 -1"/></g>
    <text x="400" y="41" text-anchor="middle" font-size="24" font-weight="700" letter-spacing="2.5" fill="#e2d0a6">PLAYER STATISTICS</text>
    <g fill="${ink}" font-size="16" font-weight="700" letter-spacing="1">${labels.map((v,i)=>`<text x="${xs[i]}" y="85" text-anchor="middle">${v}</text>`).join('')}</g>
    <path d="M36 94H764" stroke="#89764e" stroke-width="1.2"/>
    <rect x="36" y="100" width="728" height="41" rx="2" fill="#d3c49f"/>
    ${cells(row,130,ink,26,700)}${pastRows}
    <path d="M36 ${footerY-23}H764" stroke="#89764e" stroke-width="1.2"/>
    <text x="400" y="${footerY}" text-anchor="middle" fill="#594c34" font-size="13" letter-spacing="1.3" font-weight="500">PUBLIC ACTIVITY · ${current ? 'SOK897' : 'AWAITING FIRST UPDATE'}</text>
  </g>
</svg>`;
}
export async function main() {
  const token=process.env.GH_TOKEN, login=process.env.GH_LOGIN||'sok897';
  if (!token) throw new Error('GH_TOKEN is missing.');
  const now=new Date(), year=kstYear(now);
  const previous=JSON.parse((await readFile(dataPath,'utf8')).replace(/^\uFEFF/,''));
  if (previous.schemaVersion!==1 || !previous.seasons || typeof previous.seasons!=='object') throw new Error('Unexpected data format.');
  const seasons={...previous.seasons};
  for (let y=START_YEAR;y<=year;y++) {
    if (y===year || !seasons[y]?.finalized) seasons[y]={...await fetchSeason(y,now,token,login),finalized:y<year};
  }
  const svg=renderCard(seasons,year);
  await mkdir(resolve(ROOT,'assets'),{recursive:true});
  await writeFile(dataPath,JSON.stringify({schemaVersion:1,seasons},null,2)+'\n','utf8');
  await writeFile(svgPath,svg,'utf8');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--placeholder')) { await mkdir(resolve(ROOT,'assets'),{recursive:true}); await writeFile(svgPath,renderCard({},2026),'utf8'); }
  else await main();
}
