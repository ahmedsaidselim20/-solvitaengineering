// is the online payment key in place and in which mode (no secrets in the answer)
(async () => { for (const u of ['/api/invoice?xpay=1', '/api/invoice']) { const r = await fetch('https://www.solvitaengineering.com' + u); console.log(u, r.status, (await r.text()).slice(0, 600)); } })();
