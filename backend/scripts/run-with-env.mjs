import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [, , envFile, cmd, ...args] = process.argv;

if (!envFile || !cmd) {
  console.error(
    'Usage: node scripts/run-with-env.mjs <envFile> <command> [...args]',
  );
  process.exit(1);
}

const resolvedEnvPath = path.resolve(process.cwd(), envFile);
if (!fs.existsSync(resolvedEnvPath)) {
  console.error(`Environment file not found: ${resolvedEnvPath}`);
  process.exit(1);
}

process.loadEnvFile(resolvedEnvPath);
process.env.ENV_FILE = envFile;

if (process.env.DATABASE_URL?.includes('<YOUR_POSTGRES_PASSWORD>')) {
  console.error(
    `Please replace <YOUR_POSTGRES_PASSWORD> in ${envFile} with your local PostgreSQL password before running "${cmd}".`,
  );
  process.exit(1);
}

const binExt = process.platform === 'win32' ? '.cmd' : '';
const localBin = path.resolve(
  process.cwd(),
  'node_modules',
  '.bin',
  `${cmd}${binExt}`,
);
const executable = fs.existsSync(localBin) ? localBin : cmd;

const child =
  process.platform === 'win32'
    ? spawn('cmd.exe', ['/d', '/s', '/c', executable, ...args], {
        stdio: 'inherit',
        env: process.env,
      })
    : spawn(executable, args, {
        stdio: 'inherit',
        env: process.env,
      });

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
