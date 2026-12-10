// Tests for the Local Files access rules. Run with: npm test
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MODULE = path.join(__dirname, '..', 'local-files.js');

let tmp, userData, shared, outside, localFiles;

function freshModule() {
  delete require.cache[require.resolve(MODULE)];
  return require(MODULE);
}
const fakeApp = () => ({ getPath: (name) => { assert.equal(name, 'userData'); return userData; } });
const write = (p, s = 'hello') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); return p; };

beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'muse-lf-')));
  userData = path.join(tmp, 'userData');
  shared = path.join(tmp, 'docs');
  outside = path.join(tmp, 'private');
  fs.mkdirSync(userData, { recursive: true });
  write(path.join(shared, 'a.txt'), 'A');
  write(path.join(shared, 'b.txt'), 'B');
  write(path.join(shared, 'sub', 'c.md'), 'C');
  write(path.join(outside, 'secret.txt'), 'SECRET');
  write(path.join(tmp, 'docs-secret', 'x.txt'), 'X'); // sibling whose name starts with "docs"
  localFiles = freshModule();
  localFiles.init(fakeApp());
});

test('sharing a file shares only that file, not its folder', () => {
  localFiles.addAllowed(path.join(shared, 'a.txt'));
  assert.equal(localFiles.readTextFile(path.join(shared, 'a.txt')).content, 'A');
  assert.throws(() => localFiles.readTextFile(path.join(shared, 'b.txt')), /Not shared/);
  assert.throws(() => localFiles.listDirectory(shared), /Not shared/);
  assert.throws(() => localFiles.listDirectory(path.join(shared, 'a.txt')), /Not a folder/);
});

test('sharing a folder shares its contents and subfolders only', () => {
  localFiles.addAllowed(shared);
  assert.equal(localFiles.readTextFile(path.join(shared, 'b.txt')).content, 'B');
  assert.equal(localFiles.readTextFile(path.join(shared, 'sub', 'c.md')).content, 'C');
  assert.deepEqual(localFiles.listDirectory(shared).entries.map((e) => e.name), ['sub', 'a.txt', 'b.txt']);
  assert.throws(() => localFiles.readTextFile(path.join(outside, 'secret.txt')), /Not shared/);
  assert.throws(() => localFiles.readTextFile(path.join(shared, '..', 'private', 'secret.txt')), /Not shared/);
  assert.throws(() => localFiles.readTextFile(path.join(tmp, 'docs-secret', 'x.txt')), /Not shared/);
  assert.throws(() => localFiles.listDirectory(tmp), /Not shared/);
});

test('a link inside a shared folder cannot lead outside it', () => {
  const link = path.join(shared, 'escape');
  // A directory junction needs no admin rights on Windows; plain symlink elsewhere.
  fs.symlinkSync(outside, link, process.platform === 'win32' ? 'junction' : 'dir');
  localFiles.addAllowed(shared);
  assert.throws(() => localFiles.readTextFile(path.join(link, 'secret.txt')), /Not shared/);
  assert.throws(() => localFiles.listDirectory(link), /Not shared/);
});

test('grants are never written to disk and are gone after a restart', () => {
  localFiles.addAllowed(shared);
  localFiles.addAllowed(path.join(outside, 'secret.txt'));
  assert.equal(localFiles.listAllowed().length, 2);
  assert.deepEqual(fs.readdirSync(userData), [], 'nothing saved in userData');

  const restarted = freshModule(); // simulates quitting and relaunching
  restarted.init(fakeApp());
  assert.deepEqual(restarted.listAllowed(), []);
  assert.throws(() => restarted.readTextFile(path.join(shared, 'a.txt')), /Not shared/);
});

test('init deletes the grant file v0.2.0 left behind and does not load it', () => {
  const legacy = path.join(userData, 'allowed-folders.json');
  fs.writeFileSync(legacy, JSON.stringify([tmp]));
  const lf = freshModule();
  lf.init(fakeApp());
  assert.equal(fs.existsSync(legacy), false);
  assert.deepEqual(lf.listAllowed(), []);
  assert.throws(() => lf.readTextFile(path.join(outside, 'secret.txt')), /Not shared/);
});

test('revoke removes access', () => {
  localFiles.addAllowed(shared);
  localFiles.removeAllowed(shared);
  assert.deepEqual(localFiles.listAllowed(), []);
  assert.throws(() => localFiles.readTextFile(path.join(shared, 'a.txt')), /Not shared/);
});

test('listAllowed says which grants are folders and which are files', () => {
  localFiles.addAllowed(shared);
  localFiles.addAllowed(path.join(outside, 'secret.txt'));
  const byPath = Object.fromEntries(localFiles.listAllowed().map((g) => [g.path, g.isDirectory]));
  assert.deepEqual(byPath, { [shared]: true, [path.join(outside, 'secret.txt')]: false });
});

test('on Windows, path case does not matter', { skip: process.platform !== 'win32' }, () => {
  localFiles.addAllowed(shared);
  assert.equal(localFiles.readTextFile(path.join(shared, 'A.TXT')).content, 'A');
  assert.equal(localFiles.readTextFile(path.join(shared.toUpperCase(), 'b.txt')).content, 'B');
});

test('saveTextFile writes only inside a shared folder', () => {
  localFiles.addAllowed(shared);
  localFiles.saveTextFile(path.join(shared, 'new.txt'), 'N');
  assert.equal(fs.readFileSync(path.join(shared, 'new.txt'), 'utf8'), 'N');
  assert.throws(() => localFiles.saveTextFile(path.join(outside, 'new.txt'), 'N'), /Not shared|Save only/);
  assert.equal(fs.existsSync(path.join(outside, 'new.txt')), false);
});
