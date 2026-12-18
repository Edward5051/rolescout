import { SEED_JOBS } from '../src/data/jobs.ts';
import { PLATFORMS } from '../src/data/platforms.ts';

  type Row = { platform: string; jobs: number; avgMin: number; avgMax: number; featured: number };

  const rows = new Map<string, Row>();
  const problems: string[] = [];

  for (const job of SEED_JOBS) {
    const platform = PLATFORMS[job.platformId];
    if (!platform) {
      problems.push(`${job.id}: unknown platform "${job.platformId}"`);
      continue;
    }
    if (job.payMin > job.payMax) problems.push(`${job.id}: payMin is above payMax`);

    const row = rows.get(job.platformId) ?? { platform: platform.name, jobs: 0, avgMin: 0, avgMax: 0, featured: 0 };
    row.jobs += 1;
    row.avgMin += job.payMin;
    row.avgMax += job.payMax;
    if (job.featured) row.featured += 1;
    rows.set(job.platformId, row);
  }

  for (const row of rows.values()) {
    row.avgMin = Math.round(row.avgMin / row.jobs);
    row.avgMax = Math.round(row.avgMax / row.jobs);
  }

  console.table([...rows.values()]);
  console.log(`${SEED_JOBS.length} jobs checked`);

  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exit(1);
  }