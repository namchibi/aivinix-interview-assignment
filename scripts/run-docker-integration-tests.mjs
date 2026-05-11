import { spawn } from 'node:child_process';

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      ...options,
    });

    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`${command} ${args.join(' ')} failed with exit code ${code ?? -1}`));
    });
  });
}

try {
  const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  await run('docker', ['compose', 'up', '-d', '--wait', 'mysql', 'redis']);
  await run(npmCommand, ['test', '--', '--run', 'tests/integration/docker-infra.test.ts'], {
    env: {
      ...process.env,
      RUN_DOCKER_INTEGRATION: '1',
      REDIS_URL: process.env.REDIS_URL ?? 'redis://127.0.0.1:6379',
      REDIS_ITEMS_CACHE_KEY: process.env.REDIS_ITEMS_CACHE_KEY ?? 'test:items:list:docker',
      MYSQL_HOST: process.env.MYSQL_HOST ?? '127.0.0.1',
      MYSQL_PORT: process.env.MYSQL_PORT ?? '3306',
      MYSQL_USER: process.env.MYSQL_USER ?? 'aivinix',
      MYSQL_PASSWORD: process.env.MYSQL_PASSWORD ?? 'aivinix',
      MYSQL_DATABASE: process.env.MYSQL_DATABASE ?? 'aivinix',
    },
  });
} finally {
  await run('docker', ['compose', 'down', '-v']).catch(() => undefined);
}
