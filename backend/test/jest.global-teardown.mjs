import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

export default async function globalTeardown() {
  const cwd = process.cwd();
  rmSync(resolve(cwd, 'uploads-test'), { recursive: true, force: true });
  rmSync(resolve(cwd, 'prisma/test.db'), { force: true });
  rmSync(resolve(cwd, 'prisma/test.db-journal'), { force: true });
}
