import { execSync } from 'node:child_process';
import { rmSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

export default async function globalSetup() {
  const cwd = process.cwd();
  const uploadDir = resolve(cwd, 'uploads-test');
  rmSync(uploadDir, { recursive: true, force: true });
  mkdirSync(uploadDir, { recursive: true });

  execSync('pnpm exec prisma db push --skip-generate', {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: 'file:./test.db',
    },
    stdio: 'pipe',
  });
}
