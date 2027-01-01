// Run via npm so Windows and Linux use the current Node/npm installation.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { loadEnv } from 'vite';

const capture = (program, args) => execFileSync(program, args, { encoding:'utf8', stdio:['inherit','pipe','inherit'] }).trim();
const git = (...args) => capture('git', args);
const run = (...args) => execFileSync(process.execPath, args, { stdio:'inherit' });
const npm = (...args) => run(process.env.npm_execpath, ...args);
const wrangler = [process.env.npm_execpath,'exec','--yes','--','wrangler@4.177.0'];
const deployment = () => JSON.parse(capture(process.execPath,[...wrangler,'deployments','status','--json']));
const config = JSON.parse(readFileSync('wrangler.jsonc','utf8'));
assert.equal(config.name,'paintrush-takumilab');
assert.deepEqual(config.routes,[{pattern:'paintrush.takumilab.jp',custom_domain:true}]);
const branch = 'deploy/paintrush-cloudflare';
assert.equal(git('branch','--show-current'),branch);
const commit = git('rev-parse','HEAD');
git('merge-base','--is-ancestor','34472d61c58d4b52c86b014c3a763685ab90b624',commit);
assert(!git('status','--porcelain','--untracked-files=no'),'Review and integrate local edits first');
const head = () => git('ls-remote','origin','refs/heads/'+branch).split(/\s/)[0];
assert.equal(commit,head(),'Sync the production branch before releasing');
console.log('Commit',commit);
const previous = deployment();
assert(previous.id,'Existing Worker deployment required');
console.log('Previous deployment',previous.id);
// Use the local production configuration for both Vite and Wrangler's rebuild.
const publicKeys = ['GA4_MEASUREMENT_ID','GOOGLE_SITE_VERIFICATION','BING_SITE_VERIFICATION'];
const local = loadEnv('production',process.cwd(),publicKeys);
for (const key of publicKeys) {
  if (local[key]) process.env[key] = local[key].trim();
}

npm('run','typecheck');
npm('run','lint');
npm('run','audit:llm');
npm('test');
npm('run','build','--','--base=/');
run('scripts/check-site.mjs','/');
run('scripts/check-production.mjs','--before');
if (process.argv.includes('--deploy')) {
  assert.equal(head(),commit);
  assert.equal(deployment().id,previous.id,'Production changed during tests');
  npm('exec','--yes','--','wrangler@4.177.0','deploy','--keep-vars','--message','Paint Rush '+commit);
  const current = deployment();
  assert(current.id && current.id !== previous.id,'No new deployment recorded');
  console.log('Cloudflare deployment ID',current.id,'versions',current.versions);
  run('scripts/check-production.mjs');
} else {
  console.log('Preflight only. To release, run npm run release:paint -- --deploy');
}
