// Makes the Android project (a Trusted Web Activity that opens the live site full screen) from twa-manifest.json, with Google's Bubblewrap.
const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');
(async () => {
  const m = await TwaManifest.fromFile(__dirname + '/twa-manifest.json'), bad = m.validate(); if (bad) throw new Error(bad);
  await new TwaGenerator().createTwaProject(process.argv[2], m, new ConsoleLog('twa')); console.log('project ready', m.packageId, m.appVersionName, m.appVersionCode);
})().catch(e => { console.error(e); process.exit(1); });
