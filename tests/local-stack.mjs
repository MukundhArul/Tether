import { createServer, connect, isIPv4 } from 'node:net';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';

// Only credentials from the running local stack may be used here. Do not read
// the hosted project's .env.local, print CLI status, or pass admin keys to Vite.
const wsl = process.argv.includes('--tether-wsl');
const [program, ...args] = wsl
  ? [
    'wsl.exe',
    '-d',
    'TetherDocker',
    '-u',
    'root',
    '--cd',
    '/root/tether-check',
    '--',
    'env',
    'SUPABASE_TELEMETRY_DISABLED=1',
    'supabase',
  ]
  : [process.execPath, 'node_modules/supabase/dist/supabase.js'];
const result = spawnSync(program, [...args, 'status', '-o', 'env'], { encoding: 'utf8' });
if (result.status !== 0) throw Error('Start the disposable Supabase stack before running integration tests');
const settings = Object.fromEntries(
  result.stdout.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^(?:export )?([A-Z_]+)=["']?([^"']+)["']?$/);
    return match ? [[match[1], match[2]]] : [];
  }),
);
if (
  !settings.ANON_KEY || !settings.SERVICE_ROLE_KEY ||
  !['http://localhost:54321', 'http://127.0.0.1:54321'].includes(settings.API_URL)
) {
  throw Error('Expected local CLI credentials for the stack on port 54321');
}
const env = { ...process.env, TETHER_WSL: wsl ? '1' : '', LOCAL_SUPABASE_KEY: settings.ANON_KEY };
delete env.LOCAL_SERVICE_KEY;
// Some WSL installations do not forward Docker ports to Windows localhost.
// Preserve the callback URLs used by Auth and keep both listeners loopback-only.
if (wsl) {
  const ip = spawnSync(program, [...args.slice(0, 7), 'hostname', '-I'], { encoding: 'utf8' }).stdout.trim().split(/\s+/)[0];
  if (!isIPv4(ip)) throw Error('Cannot determine the local WSL address');
  for (const port of [54321, 54324]) {
    const server = createServer((client) => {
      const upstream = connect(port, ip);
      client.on('error', () => upstream.destroy());
      upstream.on('error', () => client.destroy());
      client.on('close', () => upstream.destroy());
      upstream.on('close', () => client.destroy());
      client.pipe(upstream).pipe(client);
    });
    server.listen(port - 40000, '127.0.0.1');
    await once(server, 'listening');
    server.unref();
  }
}
const run = async (name, extra = {}) => {
  const child = spawn(process.execPath, [process.env.npm_execpath, 'run', name], {
    env: { ...env, ...extra },
    stdio: 'inherit',
  });
  const [status] = await once(child, 'exit');
  if (status !== 0) process.exit(status || 1);
};
if (!process.argv.includes('--mail-only')) await run('test:e2e');
if (!process.argv.includes('--browser-only')) {
  await run('test:mail-local', { LOCAL_SERVICE_KEY: settings.SERVICE_ROLE_KEY });
}
