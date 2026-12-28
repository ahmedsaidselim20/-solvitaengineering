const nap = ms => new Promise(r => setTimeout(r, ms));
(async () => { const b = 'https://www.solvitaengineering.com';
  for (let i = 0; i < 20; i++) { const v = await (await fetch(b + '/version.json?x=' + Date.now())).text(); console.log('live', v); if (v.includes(process.env.WANT)) break; await nap(15000); }
  const r = await fetch(b + '/api/sync?rows=1'); console.log('rows', r.status, (await r.text()).slice(0, 300));
  const p = await fetch(b + '/img/cat/m3-strips3.webp'); console.log('photo', p.status);
})();
