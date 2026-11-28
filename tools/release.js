// Publishes a new version to GitHub Releases. Installed apps pick it up automatically.
// Usage: npm run release -- 1.2.1 "What changed (one line, optional)"
//   1. checks that the work is committed
//   2. sets the version in package.json, commits and pushes it
//   3. builds the installer once
//   4. uploads it to a draft GitHub Release (each file retried on a slow connection, never rebuilt),
//      then latest.yml (what the apps read), then publishes the release
// If an upload still fails, run the same command again: it resumes with the installer already built.
// --dry: shows every step that would change git, the build or GitHub, without doing it.
// Needs the GitHub CLI signed in (gh auth login). Commits and pushes on their own never reach the shop.
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const argv = process.argv.slice(2); const dry = argv.includes('--dry');
const [version, notes] = argv.filter((a) => a !== '--dry');
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', stdio: opts.quiet ? 'pipe' : 'inherit', ...opts });
const tryRun = (cmd, args) => { try { return run(cmd, args, { quiet: true }); } catch (e) { return null; } };
const show = (a) => (/\s/.test(a) ? JSON.stringify(a.length > 60 ? a.slice(0, 57) + '...' : a) : a);
// every step that changes something goes through act(): only shown in a dry run
const act = (cmd, args, opts) => { if (dry) { console.log('[dry] ' + cmd + ' ' + args.map(show).join(' ')); return ''; } return run(cmd, args, opts); };
// npx is a .cmd file on Windows: it needs the shell (its arguments here have no spaces)
const npx = (args) => (dry ? console.log('[dry] npx ' + args.join(' ')) : run(process.platform === 'win32' ? 'npx.cmd' : 'npx', args, { shell: process.platform === 'win32' }));
if (!/^\d+\.\d+\.\d+$/.test(version || '')) { console.error('usage: npm run release -- <x.y.z> "notes" [--dry]'); process.exit(2); }

const pkgFile = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
const { owner, repo: repoName } = pkg.build.publish[0];
const repo = `${owner}/${repoName}`; const tag = 'v' + version;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const resume = version === pkg.version; // same version again: finish an earlier run that failed part-way
if (!resume && !newer(version, pkg.version)) { console.error(`Version ${version} must be higher than the current ${pkg.version}.`); process.exit(2); }
if (run('git', ['status', '--porcelain'], { quiet: true }).trim()) {
  if (!dry) { console.error('Commit your changes first.'); process.exit(1); }
  console.log('[dry] (uncommitted changes: a real run would stop here)');
}
if (!fs.existsSync(path.join(root, 'desktop', 'vendor', 'secugen', 'x64', 'sgfplib.dll'))) { console.error('SecuGen runtime missing: npm run secugen -- "<SDK zip>"'); process.exit(1); }
run('gh', ['auth', 'status'], { quiet: true }); // stops here if the GitHub CLI is not signed in

const dist = path.join(root, 'dist');
const exeName = `PoultryManager-Setup-${version}.exe`;
const exe = path.join(dist, exeName); const blockmap = exe + '.blockmap';

// 1-2. version, commit, push
if (resume) console.log(`Resuming release ${version}.`);
else {
  if (dry) console.log(`[dry] set version ${version} in package.json`);
  else { pkg.version = version; fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n'); }
  act('git', ['commit', '-am', `Release ${version}`]);
}
act('git', ['push', 'origin', 'HEAD']);

// 3. build once (a resumed run reuses the installer already built)
if (!(resume && fs.existsSync(exe) && fs.existsSync(blockmap))) npx(['electron-builder', '--win', '--publish', 'never']);
if (!fs.existsSync(exe) || !fs.existsSync(blockmap)) {
  if (dry) { console.log('[dry] (installer not built yet, so the upload steps are not shown)'); process.exit(0); }
  console.error('Build did not produce ' + exeName); process.exit(1);
}

// latest.yml: tells installed apps the new version and the installer's checksum
const data = fs.readFileSync(exe);
const sha512 = crypto.createHash('sha512').update(data).digest('base64');
const latest = path.join(dist, 'latest.yml');
const yml = `version: ${version}\nfiles:\n  - url: ${exeName}\n    sha512: ${sha512}\n    size: ${data.length}\npath: ${exeName}\nsha512: ${sha512}\nreleaseDate: '${new Date().toISOString()}'\n`;
if (dry) console.log(`[dry] write dist/latest.yml: version ${version}, size ${data.length}, sha512 ${sha512.slice(0, 16)}...`);
else fs.writeFileSync(latest, yml);

// 4. draft release (apps never see a draft), files, then publish
const body = (notes ? notes + '\n\n' : '') + 'Developed by AASolutions · 0305-8592435';
const existing = tryRun('gh', ['release', 'view', tag, '--repo', repo, '--json', 'isDraft', '--jq', '.isDraft']);
if (existing === null) act('gh', ['release', 'create', tag, '--repo', repo, '--draft', '--title', tag, '--notes', body, '--target', run('git', ['rev-parse', 'HEAD'], { quiet: true }).trim()]);
else {
  console.log(`Release ${tag} already on GitHub (${existing.trim() === 'true' ? 'draft' : 'published'}).`);
  if (notes) act('gh', ['release', 'edit', tag, '--repo', repo, '--notes', body]);
}

// each try replaces the same file: what is online always matches what was built here
function upload(file) {
  const mb = (fs.statSync(file).size / 1048576).toFixed(1);
  if (dry) return act('gh', ['release', 'upload', tag, path.relative(root, file), '--repo', repo, '--clobber']);
  for (let i = 1; i <= 4; i++) {
    console.log(`Uploading ${path.basename(file)} (${mb} MB)${i > 1 ? `, try ${i} of 4` : ''}...`);
    if (tryRun('gh', ['release', 'upload', tag, file, '--repo', repo, '--clobber']) !== null) return;
    console.log('Upload failed (often a slow connection).');
  }
  console.error(`\nCould not upload ${path.basename(file)}. Check the internet, then run the same command again to resume:\n  npm run release -- ${version}`);
  process.exit(1);
}
upload(exe); upload(blockmap);

// the uploaded installer must be the one latest.yml describes
if (existing !== null || !dry) {
  const online = JSON.parse(run('gh', ['release', 'view', tag, '--repo', repo, '--json', 'assets'], { quiet: true })).assets.find((a) => a.name === exeName);
  if (dry) console.log(`[dry] installer online now: ${online ? online.size : 'none'} bytes, built here: ${data.length} bytes`);
  else if (!online || online.size !== data.length) { console.error(`Uploaded installer is ${online ? online.size : 'missing'} bytes, built ${data.length}. Run the same command again.`); process.exit(1); }
}

if (!dry) fs.writeFileSync(latest, yml);
upload(latest); // last: apps only see the update once the installer is in place
act('gh', ['release', 'edit', tag, '--repo', repo, '--draft=false', '--latest']);
console.log(`\n${dry ? '[dry] would release' : 'Released'} ${version}: https://github.com/${repo}/releases/tag/${tag}`);
