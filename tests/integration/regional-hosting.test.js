'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { resolve, sep } = require('node:path');
const vm = require('node:vm');

test('regional hosting serves exported file names and confines requests to web/', async () => {
  const template = readFileSync(resolve(__dirname, '../../infra/regional-hosting.yaml'), 'utf8');
  const code = template.split('InlineCode: |')[1].split(/\r?\nOutputs:/)[0];
  class S3Client {
    async send({ Key }) {
      assert.ok(Key.startsWith('web/'));
      return { Body: { transformToString: async () => Key } };
    }
  }
  class GetObjectCommand {
    constructor({ Key }) { this.Key = Key; }
  }
  const context = { exports: {}, require: () => ({ S3Client, GetObjectCommand }), process: { env: {} } };
  vm.runInNewContext(code, context);
  const request = rawPath => context.exports.handler({ rawPath });
  for (const path of ['/../backend.zip', '/%2e%2e/key.js', '/lambda/file.zip', '/x/../../file.txt']) {
    assert.equal((await request(path)).statusCode, 404);
  }
  assert.equal((await request('/')).body, 'web/board.html');
  for (const path of ['board', 'find-group', 'my-trips', 'sign-in', 'sign-up', 'verify']) {
    assert.equal((await request('/' + path)).body, 'web/' + path + '.html');
  }
  const root = resolve(process.env.EXPORT_DIR || 'frontend/.next-hosted');
  const entries = readdirSync(root, { recursive: true, withFileTypes: true });
  for (const entry of entries.filter(e => e.isFile() && e.name !== '.gitkeep')) {
    const path = resolve(entry.parentPath, entry.name).slice(root.length).split(sep).join('/');
    const encoded = path.replaceAll('(', '%28').replaceAll(')', '%29').replaceAll('!', '%21');
    for (const url of new Set([path, encoded])) {
      assert.equal((await request(url)).body, 'web' + path, url);
    }
  }
});
