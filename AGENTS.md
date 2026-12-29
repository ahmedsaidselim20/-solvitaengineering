# STOP: read this before changing anything (ChatGPT, Codex, Gemini, Copilot, Cursor, Claude, any developer)

This is the live shop of SOLVITA ENGINEERING (solvitaengineering.com), owned by Ahmed Saeed. Every push to `main` is live for customers within a minute.
Ahmed is happy with the site AS IT IS. He is not a programmer. Talk to him in Egyptian Arabic, short, no code.

## The one rule
**Do only what he asked for, and nothing else. Whatever he did not name stays exactly as it is.**
Do not "improve", tidy, restyle, rename, reformat, upgrade, translate, simplify or delete anything on your own. If you see a problem, tell him and wait.

## Locked: change only after he says yes to that exact change
Before touching any of these, tell him in Arabic, in one or two lines, what will look or work differently, and wait for a clear «موافق». Silence, a general request («ظبط الموقع») or an older approval is not a yes.
1. **Look**: colours (navy and gold, the CSS variables of `index.html`), fonts (Naskh / IBM Plex Sans Arabic / El Messiri), logo, header, footer, home page order, section cards, product cards, the white photo plate, buttons, the «رجوع» button, spacing. Phones and computers are separate designs: never change one while working on the other.
2. **Order and payment steps**: cart, checking the invoice, payment, "nothing is prepared before it is paid", WhatsApp and mail messages, invoice and receipt design, `/o/`, `/r/` links.
3. **Data**: names of sheets, tabs and columns, order numbers, product codes, prices, stock, discount codes, shipping prices. Never delete a product: «يظهر» = لا hides it.
4. **Contacts and legal**: phone numbers, addresses, `terms.html`, `refund-policy.html`, `privacy.html`, `delete-account.html`, `.well-known/`, search-engine files and tags.
5. **Safety**: owner sign-in checks (`BOSS`, `ADMINS`, `whoIs`), `vercel.json` headers, `api/_net.js`, `.github/workflows/`, this file, `CLAUDE.md`.

The full list of what he decided, and what he already refused, is in `CLAUDE.md`. Read the part about the thing you are changing. What he turned down must not come back.

## Never
- Never rewrite `index.html` from scratch, never send it back shortened («... rest of the code»), never move the site to a framework.
- Never write a password, key, cost, wage or customer's data in this repository: it is public.
- Never push with force, never delete `main` or `backup`.
- Never create a real shipment, payment or order as a test.

## How to work
1. Work on a new branch and open a pull request. Vercel gives it a preview link: send him that link to look at on his phone. Do not push to `main` until he says it is good.
2. Change as few lines as possible. Compare before you finish: `git diff --stat` must show only files the request needs.
3. If `index.html` changed: new build number in 4 places (`var BUILD` and `&b=` in `index.html`, `version.json`, `sw.js`).
4. Run `node tools/check.js`. It must end with `OK`.
5. The commit message of an approved change carries his own words on a line of its own: `Ahmed-OK: <what he said>`. Never write that line without a real yes. A change on `main` without it is mailed to him.
6. After his yes: merge, open the live site on a phone width, check it.

## If something broke
GitHub > Actions > «restore» > Run workflow: takes the site back to the last approved version (tags `ok-…`). Nothing is lost. The hourly `guard` also takes back a version that broke the shop.
Daily copy of the products, prices, texts and his product photos: branch `backup`.

---

# بالعربي، لأحمد ولأي مساعد
الموقع عاجب أحمد زي ما هو. **نفّذ اللي طلبه بس، وأي حاجة ماقالش عليها تفضل زي ما هي بالظبط.** الشكل والألوان والخطوط وترتيب الصفحات وخطوات الطلب والدفع والأسعار والأرقام والشيتات مقفولة: قوله الأول هتغيّر إيه في سطر، واستنى يقول «موافق» على التغيير ده بعينه. اشتغل على فرع لوحدك وابعتله رابط المعاينة يشوفه قبل ما ينزل على الموقع.
