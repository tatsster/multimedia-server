const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(process.argv[2] || '/opt/homepage/src/pages/api/widgets/glances.js', 'utf8');
const body = source.slice(source.indexOf('async function retrieveFromGlancesAPI('), source.indexOf('\nasync function handler('));
const samples = {
  cpu: { total: 2.6 },
  sensors: { data: [{ label: 'Package id 0', value: 57, type: 'temperature_core' }] },
  fs: { data: [{ mnt_point: '/', percent: 12.1 }] },
  uptime: { seconds: 741241 },
};
const context = vm.createContext({
  Buffer, logger: { error() {} },
  httpProxy: async (url) => [200, {}, Buffer.from(JSON.stringify(samples[url.split('/').pop()]))],
});
vm.runInContext(body, context);
const retrieve = (endpoint, version = 5) => context.retrieveFromGlancesAPI({ url: 'http://test', version }, endpoint);

(async () => {
  assert.ok(Array.isArray(await retrieve('sensors')), 'Glances 5 sensors must be unwrapped');
  assert.ok(Array.isArray(await retrieve('fs')), 'Glances 5 filesystems must be unwrapped');
  assert.equal(await retrieve('uptime'), '8 days, 13:54:01');
  assert.equal((await retrieve('cpu')).total, 2.6);
  samples.sensors = [{ label: 'Package id 0', value: 57 }];
  samples.uptime = '8 days, 13:54:01';
  assert.ok(Array.isArray(await retrieve('sensors', 4)), 'Glances 4 remains supported');
  assert.equal(await retrieve('uptime', 4), '8 days, 13:54:01');
  console.log('PASS: Glances 4/5 sensors, filesystems, uptime and CPU');
})().catch((error) => { console.error(error); process.exitCode = 1; });
