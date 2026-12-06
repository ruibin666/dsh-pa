import { mkdtemp, cp, readFile, writeFile, mkdir, rm, chmod } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const output = resolve(process.argv[2] ?? './dist');
await mkdir(output, { recursive: true });
const stage = await mkdtemp(join(tmpdir(), 'pa-suite-pack-'));

async function copyPluginRuntimeFiles(srcDir, dstDir, pkg) {
  await mkdir(dstDir, { recursive: true });
  const entries = Array.isArray(pkg.files) && pkg.files.length > 0 ? pkg.files : ['src', 'cordis.patch.yml'];
  const allow = new Set(['package.json', ...entries]);
  for (const rel of allow) {
    const from = join(srcDir, rel);
    if (!existsSync(from)) continue;
    const to = join(dstDir, rel);
    await mkdir(dirname(to), { recursive: true });
    await cp(from, to, {
      recursive: true,
      filter: source => {
        const norm = source.replace(/\\/g, '/');
        return !norm.includes('/node_modules') && !norm.endsWith('/.gitkeep');
      },
    });
  }
}

try {
  const bundleSrc = join(root, 'plugins/pa-bundle');
  const bundlePkg = JSON.parse(await readFile(join(bundleSrc, 'package.json'), 'utf8'));
  await copyPluginRuntimeFiles(bundleSrc, stage, bundlePkg);

  const manifest = JSON.parse(await readFile(join(stage, 'package.json'), 'utf8'));
  const modules = Object.keys(manifest.dependencies);
  manifest.dependencies = {};
  const versions = {};
  for (const name of modules) {
    const module = name.slice('@personal-agent/'.length);
    const pkg = JSON.parse(await readFile(join(root, 'plugins', 'pa-' + module, 'package.json'), 'utf8'));
    versions[name] = pkg.version;
  }
  for (const name of modules) {
    const module = name.slice('@personal-agent/'.length);
    const srcDir = join(root, 'plugins', 'pa-' + module);
    const dstDir = join(stage, 'node_modules', name);
    const pkg = JSON.parse(await readFile(join(srcDir, 'package.json'), 'utf8'));
    await copyPluginRuntimeFiles(srcDir, dstDir, pkg);
    for (const dep of Object.keys(pkg.dependencies ?? {})) {
      if (dep.startsWith('@personal-agent/')) pkg.dependencies[dep] = versions[dep] ?? '0.1.0';
    }
    for (const dep of Object.keys(pkg.peerDependencies ?? {})) {
      pkg.peerDependenciesMeta ??= {};
      pkg.peerDependenciesMeta[dep] = { optional: true };
    }
    await writeFile(join(dstDir, 'package.json'), JSON.stringify(pkg, null, 2));
    manifest.dependencies[name] = pkg.version;
  }
  const yaml = JSON.parse(await readFile(join(root, 'node_modules/yaml/package.json'), 'utf8'));
  await cp(join(root, 'node_modules/yaml'), join(stage, 'node_modules/yaml'), { recursive: true });
  manifest.dependencies.yaml = yaml.version;
  manifest.bundledDependencies = Object.keys(manifest.dependencies);

  await mkdir(join(stage, 'runtime'));
  for (const file of ['kernel.js', 'start-kernel.js', 'start-dsh-kernel.js']) {
    await cp(join(root, 'scripts', file), join(stage, 'runtime', file));
  }
  manifest.files.push('runtime');
  manifest.bin = { 'pa-kernel': './runtime/start-kernel.js', 'pa-dsh-kernel': './runtime/start-dsh-kernel.js' };
  await writeFile(join(stage, 'package.json'), JSON.stringify(manifest, null, 2));

  const result = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', output], {
    cwd: stage,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  }));
  const tgzName = result[0].filename;
  const tgzPath = join(output, tgzName);
  const sha256 = createHash('sha256').update(await readFile(tgzPath)).digest('hex');
  await writeFile(join(output, 'SHA256SUMS.txt'), `${sha256}  ${tgzName}\n`);

  for (const script of ['install.sh', 'uninstall.sh', 'install.ps1', 'uninstall.ps1']) {
    const src = join(root, 'scripts', script);
    if (existsSync(src)) {
      const dst = join(output, script);
      await cp(src, dst);
      if (script.endsWith('.sh')) await chmod(dst, 0o755);
    }
  }
  console.log(tgzPath);
} finally {
  await rm(stage, { recursive: true, force: true });
}
