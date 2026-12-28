# Solvita Engineering site — working notes

Single-page shop in `index.html`, data from Ahmed's Google Sheet (tabs: products, categories, services, projects, settings),
photos from his Drive folder «صور منتجات سولفيتا الهندسية» and from makers' own sites. Talk to Ahmed in Arabic (Egyptian), Arabic script only.

## Deploy
- Every deploy: bump `BUILD` in `index.html` (two places: `var BUILD` and `&b=` on the `/p/manifest.js` line, so new photos show at once), `version.json` and `solvita-<BUILD>` in `sw.js`.
- `git pull --rebase` before every push (another chat also edits this repo; on conflict take upstream and re-apply).
- The workspace shell cannot reach vercel.app / google.com; check the live site through the built-in browser.

## Product photos — the rule (do not change without Ahmed)
- Every product photo is shown through `/api/pcut` (white plate): the photo's plain light background is evened to pure white,
  the product is centred with a margin on an 800×800 square, and the card's image area is pure white edge to edge (`.plate`).
- A photo that cannot be shown cleanly is NOT shown and its product is hidden (never a placeholder, never a cropped photo):
  non-plain/dark/patterned background, catalogue crops (`/img/cat/` files that are not a maker's real photo), LUX ONO
  photos (patterned), or a failed self-check (not square / product touching the edge).
- Library renders (the site's own `*.webp` images, not under `/img/cat/`) keep their normal handling.
- `api/pcut.js` responses are cached for a year: whenever its output changes, bump `PCUT_V` in `index.html`.
- sharp gotcha: in one pipeline sharp resizes BEFORE extend — frame (extract+extend) to a buffer first, resize separately.
  Doing it in one chain cropped every product (fixed 2026-12-06).
- Elsewedy stranded wire photos: 1-6 mm² = `img/cat/sv-<size>-<colour>.webp` (Elsewedy's own spool photo recoloured); 10-300 mm² = `img/cat/rl-<size>-<colour>.webp` (one real photo of a wooden reel, cable recoloured, size caption on top, description says «الصورة توضيحية»). Ahmed asked for real reel photos, not 3D drawings. `sw-*`/`fx-*` = older set (fx = flexible).
- Wires section: a colour shows once per size (stranded wins; flexible and no-colour rolls stay in the sheet but are not listed). Sizes 25+ are priced per metre (unit «متر»); the wire calculator multiplies those by metres.
- Ahmed does not want tilted, upside-down or side-on spool photos: wires are shown upright, label facing the camera.
- Hand-finished photos (2026-12-25): 94 products were hidden only because the maker's photo touches its own edges; their white-plate files were made by hand and marked in `p/manifest.json` → `hand` (bake.js keeps them). Still hidden on purpose: dark-background chandeliers, photos that show another product (door locks on KNX interfaces, black reel on red/black cable, patch cord on CAT6 boxes), and 22 Unitech ladder fittings (`un-lf-*`) whose links are dead (404).
- Never send makers' studio photos through `/api/cut` (the phone-photo background remover): it eats white products.

## Importing a maker's catalogue (Ahmed drops PDFs in «📥 ارمي هنا - صور وكتالوجات المنتجات»)
1. Read the PDF from Drive (read_file_content) for codes, names, specs; never use catalogue page crops as photos.
2. Find the maker's own site and take the real product photo for each code (match by SKU/code; Zid/Woo/WordPress shops
   expose SKU + image in JSON-LD). If the shell can't reach the site, read it through a temporary Vercel endpoint or the browser.
3. Rows go to the products tab (15 columns + «يظهر»), brand in «الماركة», code prefix per maker (huyu-, tec-, la-, osa-…),
   price from the maker's list converted to EGP at Egyptian market level (Ahmed edits later). Store the maker photo link
   (or `/img/cat/<code>.jpg` mapped in `api/_osa-photos.json`) in «الصورة».
4. New sections only when needed (categories tab); add type rules to `PTYPES`/`PTIC` so section pages group into rows.
5. After import: open the section in the browser, check photos are complete and square; products whose photo fails get
   «يظهر» = لا in the sheet. Remove any temporary import endpoint.
- Duplicates: the same Arabic name in one section shows once (client-side), keep names distinct per variant.

## Videos
- Work videos for montage: `C:\Users\PC\Videos\Solvita Montage` on Ahmed's PC. Montage goes into the matching project's
  Drive folder (shows in مشروعاتنا), ≤10 MB upload (720p), never the homepage hero video.

## Projects gallery (مشروعاتنا, rebuilt 2026-12-24)
- Rows are in the `projects` tab, one per Drive project folder (under «مشروعات» folder `1883xn_sswYRhNM3CEnoJlRkBmDoUAD-X`). A project is hidden until it has a photo
  or video in the sheet or in its Drive folder; Ahmed only drops files in the folder and it appears by itself. Never add photos of another project as filler.
- «فولدر الصور» takes one or more folder links (space separated). The row «لقطات من شغلنا» reads Ahmed's two drop folders: videos `19SCOcFEy0CERzcPVRl1HfCHJiRy9wfmP`, photos `1pPZpHwqqKYsbMSEZCkyQyhOxWF2IlbwC`; whatever he drops there goes live by itself.
- First visible project shows big (`pjFeat`), the rest as cards; `openProject(i, k)` is the swipe viewer. All media of a project: `pjMedia(p)`.
- Finished montages are hosted in `img/proj/`: `<name>.mp4` (720x1280, silent, ends with solvitaengineering.com), `<name>-p.mp4` (short 480p preview, required),
  `<name>.webp` (poster, required). Put the full https link in «فيديو». If the same video is also in the Drive folder, add its id to `PJ_SKIP`.
- Client names go in «العميل» only when Ahmed says so.

## Works ribbon (شريط أعمالنا, added 2026-12-24)
- Home page, under the trust strip: `worksStrip()`. The list is Ahmed's own, in the settings tab, row «أعمالنا», one per line: `name | place | English name | English place`
  (`WORKS0` in `index.html` is the fallback copy). Names only, no client logos. Look Ahmed asked for: ONE THIN strip (cards about 54px high, icon + name + place) that glides non-stop; the card crossing the middle gets a gold edge; drag to move (`wkInit`/`wkSize`: one browser animation on the whole track, never per-card JS, because he wants it perfectly smooth; `WK.speed` = pixels per second). He turned down: two rows, gold-filled boxes, plain text line, tall cards, step-by-step carousel. It replaced the old «اشتغلنا مع» strip.

## Orders and invoices (rebuilt 2026-12-24)
- «إتمام الطلب» in the cart opens `ordDone()`: it builds the PDF and mails it (owner + the customer's email) BEFORE WhatsApp opens (phones pause the page once WhatsApp is in front), then lights the WhatsApp button. Pressing it empties the cart by itself (Ahmed asked) and the panel turns into «طلبك اتسجل» with «تابع طلبك», «كمّل تسوق» and a link to send the message again.
- `ordText(true)` = the WhatsApp message, changed by Ahmed on 2026-12-26 (i715249, link hardened in i715250): NO product list in the chat, only title, order number, name, total and the full link `https://www.solvitaengineering.com/o/<key>`, whose picture card (`img/invoice-card3.jpg`, og tags in `api/invoice.js`) looks like a button and opens the full invoice with photos. Under it «قيّم الشركة» with `/rate` (redirect to `#rate`); the same wording «افتح الفاتورة وتابع طلبك» and rating link are in the owner's invoice message, the stage messages, the mails, column U of the orders sheet and the order page (Ahmed, i715251). THE CARD PICTURE AND THIS MESSAGE LAYOUT ARE FIXED for every invoice until Ahmed says otherwise (2026-12-26, i715252). WhatsApp Web cuts the picture to its middle square and shows it about 90px wide, so everything on it must sit in the middle 630x630 and be large; a changed picture needs a new file name (WhatsApp caches it). The invoice link stays FIRST: WhatsApp draws the card of the first link only. WhatsApp links cannot carry real buttons or a logo inside the text. No emoji (they arrive broken). Only when the order could not be saved in the orders book the full product list is sent, without a link. WhatsApp adds the text to an unsent draft, so the send button works once per order and «جرّب تاني» sends only the order number and link; a closing line keeps the link from being the last word.
- `/o/<key>` (older: `/o/<date>-<time>-<key>`) = `api/invoice.js?o=` + `_orders.js` `open()`: preview card for WhatsApp, then jumps to `ordLink()` = `#order/<no>/<pay>/<total>/<id:qty,…>/<key>`, which `vOrder` turns into the invoice page. No customer data in either link; prices come from the live catalogue, never from the link.
- `freshen()`: before an order is placed the page checks `version.json`; an old version updates itself first and opens the cart again as it was (phones keep old pages open for hours and sent orders with the old message).
- A WhatsApp link can't carry a file. `ivShareBtn` («ابعت الفاتورة ملف PDF», phones only) opens the share sheet with the PDF itself.
- `ivPages(state, host)` draws the invoice as A4 pages (`.ip`), used by the PDF (`ivBlob`), print, the order page and the owner's `#invoice` editor. Orders say «فاتورة مبدئية», the owner's invoices say «فاتورة».
- Emails: `api/invoice.js` (Brevo/Resend key and OWNER_EMAIL are Vercel variables; GET answers `{on:true}` when a key is set). Mail HTML = tables + inline styles only.

- Owner's invoice editor (`#invoice`, 2026-12-26): amounts are text boxes read through `ivDig()` (Arabic digits count), quantity has − / + buttons, and `appBusy()` keeps the page from updating itself while an invoice is open (edits live only in memory).
- The owner's invoices show the photos too, on the page and in the PDF (`ivImg()`: product code, then exact name; a hand-typed item gets the logo; Ahmed, 2026-12-26).
- «+ إضافة بند» opens a product picker (`ivPick()`: search, section, tap to add, «بند يدوي» for a typed line); the discount is a percentage by default with a % / ج.م switch (`INV.dp`); more paid than the total shows as «زيادة للعميل» (Ahmed, 2026-12-26).
- Every line of an invoice has a photo (Ahmed, 2026-12-25): `ivPic()` shows the original photo when the shop hides it (`/p/no-…`), and the logo when the product has none.
- THE OWNER'S INVOICE IS AN ORDER (Ahmed, 2026-12-26, i715243). «إرسال للعميل» / «واتساب» / «إيميل» → `ivGo()`: saves it in the orders book (`kind:'inv'` → `saveInv()`), builds the PDF, mails it (`invmail` → `invMail()`), then lights «ابعت على واتساب» with the message and `/o/<key>`. Computers open WhatsApp WEB (must be linked to 01032330331), phones wa.me on the customer's chat. «بدون أسعار» lists still go through `ivPdf()` and are not orders.
  - Order link `#order/<no>/inv/<total>/<id:qty,…>/<key>`; its lines come from `GET ?inv=<no>&k=<key>` (hidden column V, no personal data). Same number + same key = update of the same row and of its block in «الأصناف»; another key = 409 and the page takes a new number. New invoices start at «اتأكد» («بيتجهز» when paid in full); «آجل» in the payment terms lifts the pay-first rule.
  - Owner calls (`inv`, `invget`, `invmail`, `stage`) need his Google sign-in token: `whoIs()` + `BOSS` in `api/invoice.js` (same addresses as `ADMINS`).
  - Order page opened by the owner shows «إدارة الطلب» (`ownBox()`): stage buttons, «المدفوع», and one tap for «استلمت الباقي» / «رجّعتله المبلغ». Each mails the customer at once and returns the WhatsApp text (`waSay()`).
  - Edited after payment: total up = «الباقي», total down = «ليك عندنا». Hidden column W = the amount the customer was last told; the next change of «المدفوع» (sheet or page) is announced as the difference: balance received, or `isBack()` = money given back. Column T shows the balance or «ليه عندك X». Writing 0 in the sheet sends nothing (the Apps Script skips it): full refund of a cancelled order is done from the order page.
  - Refunds (Ahmed, 2026-12-26, i715245): column Z «استرداد للعميل» of «الطلبات» is EMPTY; Ahmed types in it how much he sent back (in all). He refused a link there. The hidden header cell Y1 = `IMPORTDATA(…/api/invoice?refunds=<sum of Z>)`, so typing calls the site; `refunds()` in `_orders.js` reads the sheet itself (the call is never trusted), waits 4 s, refuses more than what the customer is owed (says so in column R), writes S, W, X (sum given back), Y (day), Z in one all-or-nothing write, and `refundsIn()` mails the customer his invoice «تم استرداد المبلغ لك». That formula works only after «Allow access» in the sheet on a computer (else Y1 = #REF!), so the site also looks by itself: `refundsIn(true)` on every order page and site visit (`fresh()`, from rows already read), and the GitHub workflow `refunds` every 10 minutes. The Apps Script only watches columns C and S, that is why it is not used here. The order page button does the same with the PDF attached. «المدفوع» stays what we hold NOW, so invoices show paid + back (`I.back`, `I.backAt`, `I.off`).
  - Invoice look (Ahmed asked twice for a more beautiful one, 2026-12-26, i715246): navy header with quiet hexagons and a gold line, titles in El Messiri, all other text in IBM Plex Sans Arabic, box with the amount due, green strip «تم استرداد المبلغ لك» right under the customer's data, navy total panel, QR code (`/qr.js`, `ivQr()`). `ivPages()` draws again with lower rows (`.cz`) when that keeps the invoice on one page (about 8-9 lines). He turned down the plain white version. The on-screen editor follows the same look.
  - Automatic WhatsApp is NOT connected: his number is on the Business app, so it needs a Meta partner with coexistence and a card that pays in dollars (checked 2026-12-26: 360dialog from EUR 49 a month; per-message providers such as Telnyx; Meta about $0.0036 per utility message to Egypt). Ahmed decides. Until then WhatsApp is one tap.
- Google Sheets allows 60 reads a minute for the site's account; on 2026-12-26 that ran out for a minute and order pages failed. `api()` in `_orders.js` waits and retries on 429. All questions about «الطلبات» come from ONE shared read, `snap(maxAge)` (kept 12 s, up to 15 minutes old when Google refuses); `row(no)` without an age reads now. `/o/<key>` is also kept at Vercel's edge, so the WhatsApp link opens even when Google is busy. Do not add reads to calls made on every visit.
- `ivText()` writes numbers without commas: WhatsApp scrambles «1,550.00» inside Arabic.
- Orders book: `ordBook()` posts every order (`kind:'order'`) to `api/invoice.js`, which writes it with `api/_orders.js` into Ahmed's PRIVATE sheet «طلبات سولفيتا (خاص)» (`1NYqJ6bPDof_Fdfd0GU8FCJMIFMEEoHCvOBYs_pCKOpM`, shared with the account the site really uses, `firebase-adminsdk-fbsvc@solvita-277ec`; `solvita-sheet-bot` is not needed there). Never share it by link and never copy customer data into the shop sheet, which is public.
- Layout Ahmed asked for: «الطلبات» = ONE thin line per order, products only as a small link («29 صنف») to the tab «الأصناف» (sheetId 77), where each order is a block grouped by shop section (`detail()`; hidden column E = order number, used by the link's MATCH). Hidden column O of «الطلبات» = the full order link, read by `open()`: never delete or move it. If the products tab breaks, the order is still saved, with products in the cell.
- One tap to pay (Ahmed, 2026-12-28, i715266): `payGo()`/`payUrl()`. InstaPay opens on a transfer to him only with his own link (shop sheet, settings, «لينك إنستاباي», `https://ipn.eg/S/…`; any other address is refused). Vodafone Cash: «لينك فودافون كاش» if given, else the ready code `*9*7*number*amount#` on Android, else (iPhones do not dial such codes) the Ana Vodafone app with the number copied. Shown in the last order step when everything is in stock with a known delivery price, and on the order page after «اتأكد». A transfer tells the site nothing: he records it.
- The cart asks for the address as Bosta needs it (Ahmed, 2026-12-28): governorate, zone + district by Bosta's names (`GET /api/invoice?areas=<n>`, kept a day), street, building, floor, flat. One text (`shipAddr()`): «القاهرة، عين شمس - الزهراء، شارع …، عمارة 30»; `guessArea()` reads the district back, so the Bosta form fills by itself. If the list does not load, the order goes through without it.
- Discount codes (added 2026-12-24): private sheet, tab «أكواد الخصم» (sheetId 78): الكود، الخصم (10% or 200)، أقل طلب، أقصى خصم، ينتهي يوم، أقصى عدد مرات، شغال، اتستخدم. Only Ahmed sets codes and values; never list codes on the site or in the shop sheet. `coupon()`/`discOf()` in `_orders.js`; an unreadable row = code off. `add()` works the discount out again (never trusts the page), counts the use, and writes code + amount in columns P, Q of «الطلبات». The cart box (`cpHtml`) shows only while some code is on (`GET /api/invoice` → `codes`). The order page gets the amount from `?track=` (`disc`).
- Payments (added 2026-12-25): Ahmed types what he received in column S «المدفوع» of «الطلبات» (T «الباقي» is a formula in its header cell). `GET /api/invoice?track=<no>&k=<key>` adds `{paid,total}` only when the order's secret key matches. Shown by `paidBox()` on the order page, a chip in the orders list, and «المدفوع / الباقي» in `ivPages` (page + PDF); the owner's `#invoice` editor has its own «المدفوع» field. The site never marks anything as paid by itself.
- Mail (changed 2026-12-24): Ahmed could not get into the Vercel account (2FA) to replace the invalid Resend key, so mail goes through his own Gmail: `tools/mail-script.gs`, an Apps Script web app inside the private orders sheet; its address and password are in the tab «إعدادات خاصة» B2/B3 (`mailer()`), never in the repo. Free Gmail allows about 100 recipients a day. Resend/Brevo stay as the fallback when B2 is empty. `GET /api/invoice?mail=1` checks it without sending.
- Mail from the shop's own domain (ready since 2026-12-24, waits for Ahmed): Resend key in the private sheet, tab «إعدادات خاصة» B4 (never in chat or repo); `send()` tries Resend from `invoice@solvitaengineering.com` first and falls back to the Gmail script. Needs the domain verified in Resend; the domain's DNS is run by info@it-plus.co (ns1/ns2.host-in.net). `?mail=1` → `{gmail, key, domain}`.
- Mail look (Ahmed, 2026-12-26, i715248: product photos and the PDF's colours in every mail with products): header = picture `img/mail-head.png`, each line `item()` with `/wa-photo/<code>.jpg?s=1` (180px, logo when there is no photo), gold total panel `totalP()`, green refund panel. Pictures are the only thing Gmail's dark mode does not repaint.
- Mail design: only light areas with dark text (Gmail on phones repaints dark areas in dark mode: navy came out lilac); the customer's copy links only to the shop's own site, no wa.me links (Spam).
- Mail result: `mark()` writes in column R of the order what happened to its invoice mail («الفاتورة اتبعتت للاتنين 22:40», «الإيميل فشل»): look there first when Ahmed says mail stopped. On 2026-12-24 customer invoices sent from the personal Gmail landed in Spam; the lasting fix is sending from the shop's own domain.
- Status and payment messages (rebuilt 2026-12-25): when Ahmed changes «الحالة» or «المدفوع», `onStatus` in `tools/mail-script.gs` (Apps Script edit trigger, made by running `setup`; the live copy is in his Apps Script, pasted by him) asks the site (`POST /api/invoice` `kind:'news'`, password = «إعدادات خاصة» B3). The site writes the mail (`newsMail()`, `SAY`), sends it from the shop's domain when the Resend key works, otherwise returns it and the script sends it from his Gmail. So design/text changes need no new paste. What was sent is kept in the script's document properties (no doubles) and logged in column R; `setup` writes its result in «إعدادات خاصة» A5:B5. Column U «بلّغه واتساب» = one formula in the header cell: a wa.me link with the latest status and payment, one tap by Ahmed (automatic WhatsApp needs the WhatsApp API, not connected yet).
- NOTHING IS PREPARED BEFORE IT IS PAID (Ahmed, 2026-12-25): `needPay()` = nothing in «المدفوع», not cash on delivery, no word «آجل» in «ملاحظاتك». «اتأكد» on such an order mails «طلبك اتأكد، يرجى الدفع» with the online button and the transfer numbers (settings tab); «بيتجهز»/«خرج للتوصيل»/«اتسلّم» puts it back to «اتأكد» and asks the customer to pay (column R says so). Any amount written in «المدفوع» (a deposit too) opens the way. Paid in full moves the order one step by itself (`advance()`: جديد → اتأكد → بيتجهز), in the same mail as the payment.
- Order strip (`#ordBar`, `obLoad`/`obDraw`, Ahmed asked 2026-12-25): under the header on every page while an order is on its way: stage, five-part bar, «ادفع دلوقتي» or «تابع طلبك». It matters because the mails still land in Spam (checked 2026-12-25).
- Ahmed's own copies: every status/payment mail also goes to him («نسخة ليك: …»), like new orders and online payments. Addresses: private sheet «إعدادات خاصة» B8 (`owners()`), up to 3. Each copy counts in Gmail's ~100 a day.
- Ahmed changes «الحالة» there (جديد، اتأكد، بيتجهز، خرج للتوصيل، اتسلّم، اتلغى); `GET /api/invoice?track=<no>&k=<key>` answers only when the order's secret key matches (`knows()`, since 2026-12-25; Ahmed: nobody but him sees customers' data), otherwise `{}`; `ordTrack()` draws it on the order page. A signed-in customer sees all his orders by himself, on any device, without typing a number (Ahmed asked): `ordSync()` = the account's Firestore list + POST `kind:'mine'` (Firebase token checked in `whoIs()`, only a verified email, rows with the same email); they leave the device on sign-out. For everyone else `#track` («تابع طلبك», same page as `#orders`) = this device's orders first, then a folded form with order number + phone (POST `kind:'find'`, both must match, returns only the order's page address) and this device's orders with «اطلب تاني» (`reorder`). It is linked from the top bar, the sections menu, the footer, the last order step and `trackBand()` on the home page (only without a recent order; with one, the order strip shows instead).

## Online payment, XPay (added 2026-12-25)
- `api/_xpay.js`, called from `api/invoice.js`. Hosted page (`POST https://api.xpay.app/checkout/sessions`); cards never touch our site. Key: Ahmed's private sheet, «إعدادات خاصة» B6, he pastes it himself (never in chat or repo).
- WHEN the customer pays (Ahmed, 2026-12-25): available products = at once, right after placing the order (box in the last order step, and on the order page); anything else = after he sets «اتأكد» or later. `payable()` in `_orders.js` decides on the server: order placed with method `online`, every line in the shop sheet with «متوفر» = نعم, an EGP price equal to today's, the same lines in «الأصناف», and the total adds up (minus the discount). Services, dollar prices and changed totals wait. Never loosen it: order prices come from the customer's page.
- Payment choices in the cart = tiles side by side with a drawing each (`payTile()`, `PAYPIC`, Ahmed asked 2026-12-26): our own drawings, no company logos.
- Until the key is live, ordinary customers see the card tile marked «قريبًا» (`paySoon()`, Ahmed 2026-12-26): a tap only shows a message, it cannot be chosen. With `sk_live_` it becomes a normal choice by itself.
- `sw.js` must never answer `/api/invoice` from its cache: until i715232 installed copies showed the previous payment options and order stage first.
- Cart option: `payOn()`, `PAYON` from `GET /api/invoice`. `payWait` = the page says the button comes after confirmation.
- `sk_test_` key = shown only for the owner's emails or a customer name with «تجربة»; `sk_live_` = all confirmed orders, at once.
- The browser and the webhook (`/api/invoice?hook=xpay`) are never believed: `settle()` reads the session from XPay with the key, then writes the log tab «مدفوعات أونلاين» (sheetId 80) and adds to «المدفوع» in one all-or-nothing write (unique metadata id = no doubles). Mails to customer and owner: `paidIn()`.
- `GET /api/invoice?xpay=1` = check: key, mode, webhook address (adds it when missing). No customer name, phone or email is sent to XPay.

## Home page sections (redesigned 2026-12-25)
- DESKTOP STAYS AS IT IS: Ahmed had the 2026-12-25 desktop redesign (large white cards) taken back the same hour. Never restyle desktop when he sends a phone screenshot; phone changes go inside `max-width:860px`.
- Phones have their own block: `mxHome()`/`mxTile()` (`.mx-*`, shown up to 860px, where `.depts` is hidden): since 2026-12-25 23:55 one framed card per section (white photo with a margin, name always two lines high, gold count), all cards of a row the same height, 3 and a bit per row, one swipeable row per department. He rejected big cards on phones, and the gold circles inside dark boxes. Tile photos: `img/cat/m-<id>.webp` (480px, product trimmed to fill the tile, real product photos chosen 2026-12-25 because he asked for the best ones), phones only, through `mxImg()`; a new photo in the categories tab replaces it by itself.

- 2026-12-25 evening: Ahmed sent a DESKTOP screenshot of the section tiles («ظبطلي الشكل دا»), so they were tidied (i715217, block «home section tiles on desktop», `min-width:861px`): still dark cards, same chosen photos as the phone (`mxImg`), plain gold count with no pill, all tiles one size; a department whose last row misses one tile gets «كل منتجات …» (`shelfFill(cs, d)`). New sections need `img/cat/m-<id>.webp` + a line in `MXI`.

- «منتجات مقترحة» on the home page = 4 products, always a full row (2x2 on phones): pick only products whose card shows (`!noPh(p)`) BEFORE cutting the list, otherwise hidden cards leave a gap (Ahmed complained 2026-12-25).

## PVC conduit section (added 2026-12-25)
- Category `pvc` «مواسير PVC وإكسسواراتها» (before `conduits`, which keeps hoses, flexible and EMT). 79 Engineering Home products: codes `pvc-*` plus the 13 older `hz-m-*` fittings moved in. Groups and size order: `PV` in `ptype()` and `groupedRows()`.
- Photos `img/cat/pv-<kind>-<size>.webp`: one real photo per kind, size written on top (grey pipes = the white photo darkened, «الصورة توضيحية»), ready files in `p/`.
- Prices = Egyptian market December 2026; Ahmed edits them in the sheet. Empty price = on request (63 mm pipe, springs 32-50).

## Boxes section (added 2026-12-25)
- Category `boxes` «علب كهرباء وبواطات»: Ahmed asked for all kinds and sizes, Mostafa Mahmoud, «نوايجا» (= New Ega, نيو إيجا) and other makers, each kind on its own. Two rows of buttons: kind (`BXK`, sheet column «النوع», empty = worked out from the name in `btype()`), then maker (`BXS`). `Headings go by kind, then by maker once a kind is chosen. ltView()`/`ltRows()` are shared with the chandeliers through `lxOf()`.
- 144 new rows `bx-<mm|ne|aa|eh|sg|se|bt>-…` + 24 older boxes moved in from the PVC, conduits and panels sections. Names, prices and photos: tawredaat.com (`/ar-eg/collections/junction-boxes/products.json`), some prices from ahmedelsallab.com and souqled.com, rounded up, 25 Dec 2026.
- Photos in `p/` are hand-finished (`hand`): product larger, size on top, maker's logo kept. Rows hidden («يظهر» = لا): 14 Mostafa Mahmoud waterproof boxes (prices known, no clean photo: souqled's carry its own watermark) and `bx-aa-4w-32` (photo of another product).

## Tapes, heat shrink, ties, terminals (one section since i715239, 2026-12-26)
- Ahmed asked for «شريط لحام وريكم وقفزان بلاستيك وترامل وكل الاكسسوارات دي» alone in one section. Category id `terminals`, now «شريط لحام وريكم وترامل وإكسسواراتها». His trade words: ريكم = heat shrink, قفيز/قفزان بلاستيك = cable ties, ترامل = insulated crimp terminals, روزتة = terminal strip. Use them in names.
- Kinds and order: `AC` in `ptype()` (by the start of the name), sizes in `groupedRows()`. Lugs, sleeves, glands, nail clips and wire pullers are in it too.
- New rows `ac-*` (89 with some `hz-lug-*`/`hz-servel-*`). Photos `img/cat/ac-<...>.webp` are our own renders or recoloured photos with the size on top («الصورة توضيحية»), ready files in `p/` (`hand`). Never take photos from makerselectronics.com (other shops' marks removed) and do not read totalmsr.com (robots.txt).
- Prices = Egyptian market level 26 Dec 2026, ties and some terminals estimated; strips 10-40 mm on request until Ahmed gives prices.

## LED profiles, strips and hose (i715242, 2026-12-26)
- Ahmed asked for «ليد بروفيل كل انواعه وليدات 24 و12 و220 وخرطوم ليد». Category `profile` «ليد بروفيل» (codes `lp-*`) and `strips` «شرايط وخراطيم ليد ومحولات» (codes `ls-*` + older `la-*`, `hz-*`). Kind = sheet column «النوع»; lists and order: `LL` in `ptype()`; short texts in `useFor`.
- Profile drawings `img/cat/lp-*.webp` = our own renders with size and colour on top («الصورة رسم توضيحي للشكل»). Photos of the rest: `cdn.shopify.com/s/files/1/0666/0636/6969/` (webp files need an `accept: image/webp` header, else 404: `_pcutcore.js`).
- `tools/extra-links.json` = photo links to make before their rows are in the sheet, to look at them first; empty it afterwards.
- Priced: ready-made profiles, strips, hose, power supplies (Egyptian shop prices, Dec 2026). Large, plaster, suspended, floor and stair profiles are on request until Ahmed gives prices.

## Cable tray & trunk, and plastic trunking (two sections since i715213, 2026-12-25)
- Ahmed asked for plastic trunking ALONE in its own section and one full section for cable tray + cable trunk, sizes up to 1 m wide.
- `trays` «كابل تراي وكابل ترنك»: galvanized perforated trays (`tr2-perf-*`, 50 and 100 mm high, 50-1000 wide, priced per metre), steel trunking (`tr2-trunk-*`), fittings of each (`tr2-elbow/b45/tee/cross/velbow/oriser/red/cover/conn-*`, `tr2-tf*`), brackets.
- `pvctrunk` «ترنك بلاستيك وإكسسواراته»: `tr2-pvc-*`, `tr2-slot-*`, `tr2-pa-*`.
- Old trays taken off the site at his request, still in the sheet with «يظهر» = لا: ladders (`tr2-lad-*`, `un-lf-*`), wire mesh (`tr2-mesh-*`), stainless (`tr2-perf-ss-*`).
- Groups and size order for both: `TV` in `ptype()`, `groupedRows()`. Photos `img/cat/tg-<kind>-<size>.webp`: one photo per kind with the size on top, ready files in `p/` (`hand`).
- Priced: perforated trays (Egyptian market level) and PVC trunking. Everything else on request until Ahmed gives prices.

## Chandeliers, pendants and wall lights (one section since i715214, 2026-12-25)
- Ahmed asked for all of them inside the chandeliers section, each kind and each style on its own. Category `chandeliers` «نجف ودلايات وأباليك»; rows `pendants` and `sconces` are hidden, their old links open the right kind (`LTGO`).
- The new sheet column Q «النوع» decides: kind + style, e.g. «نجف مودرن», «دلايات كلاسيك», «أباليك نيو كلاسيك» (oriental brass = كلاسيك). Empty = worked out from the name (`ltype()`). Two rows of buttons: `ltView()`; headings between groups: `ltRows()`.
- Styles and photos come from the maker, by code: `https://kandilegypt.com/search/suggest.json?q=<code without kd->&resources[type]=product&resources[limit]=1` (tags Modern / New Classic / Classic / Oriental). On 2026-12-25 twelve wrong or missing photos were replaced from there. Check the photo against the code when adding Kandil products.
- 392 Kandil products were added on 2026-12-25 («نزل عدد كتير»): code `kd-<SKU>`, price = the maker's selling price that day (many were on sale), lanterns count as «دلايات كلاسيك». Lists by collection: `https://kandilegypt.com/collections/<name>/products.json?limit=30&page=N`. The section shows 48 at a time (`ST.lim`).

## Back = one step (Ahmed's rule, 2026-12-24)
- Going back never throws the customer out of more than one step. Every panel over the page (cart, last order step, sign-in, project viewer, sections, assistant) adds one browser-history step (`LAY`, `layWatch`, the `popstate` handler): the phone's back button or swipe closes only that panel; from the last order step it returns to the cart, like the «رجوع» button there (`data-ordbk`). New panels put in `#layer` get this by themselves.
- Visible back button on computers (`.pg-back`, Ahmed 2026-12-27, i715263): order page, my orders, invoice editor, `#desk` (pages without breadcrumbs), added by `appChrome()`; phones have the round `#fabBack`. With nothing behind the page: order → `#desk` for him, `#orders` for a customer, others → home.
- An order changed after going back, before it was sent, gets a new number and closes the earlier row (`prev` → `replace()`: «اتلغى» + a note), so the orders book has no doubles.

## Pages for Google (added 2026-12-24)
- `/product/<code>`, `/category/<id>`, `/catalog`, `/sitemap.xml` are made by `api/_seo.js` (through `api/folder.js?seo=`, because the plan allows 12 functions), from the live sheet, cached one hour.
- It reads the shop's own functions out of `index.html` by name (`NAMES`). After renaming or adding a helper used by `sheetProducts`, `ptype`, `pcut`, `noPh` or `wireOrder`, run `node tools/seo-test.js products.csv categories.csv`.

## Avatto & KNX (added 2026-12-24)
- Ahmed had the separate «سمارت هوم وKNX» section moved into «المنزل الذكي» (`smart`): Avatto is its own group, KNX its own group per brand
  («KNX Theben», «KNX شنايدر», …), first in the section. The category row `smart-knx` is hidden; `#cat-smart-knx` redirects to `#cat-smart`.
- The older smart products (MOES, Tuya, Philips, …) stay until Ahmed says to delete them.
- 159 products from Domotec's integrator price list (16 Dec 2026). Shop price = list price + 14% VAT + 100 EGP per piece (Ahmed's rule).
  The list prices are his cost: never put them in the sheet, the repo or on the site.
- KNX items stay in dollars: write the price in the sheet as `133 $`. Dollar products are ordered on WhatsApp, not through the EGP cart.
- Codes: `av-zb-`/`av-wf-` Avatto Zigbee/Wi-Fi, `tb-<code>` Theben, `in-` Intesis, `dx-` Drapex, `sl-` Synclock, `oh-` 1Home. Grouping rules: `SKX` in `index.html`.
- Products without a good photo are in the sheet with «يظهر» = لا. Theben photos: `og:image` of `https://www.theben.de/product/<code>`.
- Photo sources: `cdn.webshopapp.com/shops/285094/files/<image_id>/image.jpg` (knxwarehouse.com, list with ids: `/en/brands/theben/page1.ajax?limit=100`), Avatto Zigbee modules/sensors from berrybase.de. These cut-out photos get a white margin in `_pcutcore.js`.

## Contact (Ahmed's rule, 2026-12-25)
- Every contact with customers (orders, questions, invoices, mails) goes through WhatsApp Business 01032330331. His personal number 01224427795 appears only as «للطوارئ فقط» in the footer (settings tab, «رقم الطوارئ») and as the InstaPay / Vodafone Cash number for transfers; never as a normal contact or a WhatsApp link.

## WhatsApp Business catalogue (added 2026-12-25)
- Ahmed's own number 01032330331 is on the WhatsApp Business app. Products reach its catalogue through Meta Commerce Manager, which reads `/whatsapp-catalog.csv` on a schedule
  (`waFeed` in `api/_seo.js`, from the live sheet). Then in the app: Tools > Catalog > More > Catalog settings > Connect catalog (needs his Facebook page linked).
- CONNECTED 2026-12-27: in Ahmed's Meta business «Solvita Engineering» (1589749164211303, opened with his own Facebook login in the desktop app's built-in browser) the catalogue «Solvita Engineering Products» (1510700184512795) reads the feed every day at 20:39 Cairo, and is connected to 01032330331 in WhatsApp Manager > Catalog with the catalogue icon and cart ON. The app was already linked to that business, so nothing was needed on the phone. No card, no ads. The other business in his account («Al-Saeed Technology») is not for this shop.
- Only good-looking products (Ahmed, 2026-12-27: no terminals, boxes, plates or cables there): hand-picked list `api/_wa-pick.json`, best first (chandeliers, smart home, outdoor, track, cameras); WhatsApp itself decides which six show on the profile, so every item in the list must look good. At most 500 (`WAMAX`); pound prices and available products only. `/wa-photo/<code>.jpg` = the shop photo as JPG on white (Meta refuses webp).
- Cover pictures for the profile are 2000x803; the profile picture covers the bottom middle (35-65% across, from 40% down).

## Assistant and WhatsApp auto-reply (2026-12-27, i715253)
- Ahmed wants WhatsApp to answer customers by itself and does NOT want to pay (no ads, no WhatsApp API). Free way: the greeting / away message of his WhatsApp Business app (he pastes it himself) carries `/ask` → `/#ask`, which opens the site's assistant (`api/ai.js`, Gemini) over the home page.
- The assistant reads about 100 product lines, not the whole shop: `aiCatalog()` picks the ones that fit the customer's words (`aiAsked`, `AISYN` synonyms) and adds the list of all sections. Before this it saw only the first ~150 products and denied selling 3 mm wire and LED profiles. It must send refunds, invoices, complaints and special prices to Ahmed.

## Facebook page (2026-12-27)
- Page «Solvita Engineering» (id 1585629567956596, profile.php?id=61598241170918), managed from Ahmed's login. Facebook Shops do not exist for Egypt («المتاجر غير متوفرة في بلدك»), so products are shown as posts that link to `/category/<id>`; the picture is `img/fb/<id>.jpg` (`SHARE` in `api/_seo.js`). The desktop app's browser cannot upload files, so photo posts are published by Ahmed; link posts can be made for him after he approves the text.
- 8 link posts published 2026-12-27 (strips, breakers, cameras, smart, track, outdoor, chandeliers, cables). Facebook allows this page only 8 links a MONTH in posts, reels and comments (more = paid Meta One, he does not pay): December 2026 is used up, so other posts carry no link, only the WhatsApp number. New pictures need og width/height (already in `page()`), else the first share shows no picture.

## Google Play app (started 2026-12-26)
- The app is the live site in a Trusted Web Activity: package `com.solvitaengineering.app` (can never change after the first upload). Settings: `tools/android/twa-manifest.json`; the GitHub workflow `android-app` builds the UNSIGNED bundle and commits it as `tools/android/out/unsigned.aab` (the workspace cannot download workflow artifacts); it is signed (jarsigner, alias `solvita`) in the workspace with the upload key. The key and its password were given to Ahmed as a file: never in the repo or in chat.
- Site changes reach the app at once; a new bundle is needed only for name, icon, colours or Android version (raise `appVersionCode`).
- `.well-known/assetlinks.json` must hold the SHA-256 of Google's own signing key too (Play Console > App integrity) after the first upload, otherwise the app shows a browser bar.
- Google asks for `privacy.html` and `delete-account.html` (static) and account deletion inside the app (`delAccount()`). Keep them true when the data we collect changes.

- 2026-12-27: page album «المنتجات والأسعار» (set a.122095048527608039), 90 products, one picture each: beige background, name on top, price in a navy pill. That is the look he chose; he turned down the navy frame and pictures with several products. He uploads the files himself (the desktop app's browser cannot).

## Visitors counter (Ahmed, 2026-12-27, i715257)
- The number in the header is hidden from everybody but him until it reaches 1000 (`VIS_MIN`, and `SHOW` in `api/_visit.js`: the server itself sends 0 to anyone else, he is known by his Google sign-in). From 1000 it shows to all by itself.
- The visits log (tab «زوار») is in his PRIVATE sheet; it used to be in the shop sheet, which anyone with the link can read. Never move it back.

## Market prices and profit (Ahmed, 2026-12-27)
- He wants market prices kept up to date by themselves, his profit % worked out, and both linked to the site's prices. Private sheet, tabs «الأسعار والمكسب» (sheetId 81, one row per visible product), «نسب المكسب» (82, per section) and the hidden «سوق خام» (83; G1 = place in today's round). Engine: `api/_market.js`, called by the workflow `market` through `GET /api/invoice?market=1` (answers counts only). It must run without Claude (he asked): the workflow also re-enables itself and `refunds`, because GitHub stops scheduled jobs of a quiet public repo after 60 days. GitHub really fires these timers only every 3-6 hours (seen 2026-12-27), so `marketTick()` does a step on visits that open the cart, and the button «طبّق الأسعار المعتمدة» on `#desk` applies his ticks at once.
- Sources (public price lists, `SRC`): hegazy-group.com (`hz-*`, by product id or photo), kandilegypt.com (`kd-*`, SKU), tawredaat.com (`bx-*`, photo), elwardany.shop (`ls-*`/`lp-*`, photo), speed4tradingstore.com and alfathtechnology.com (`hik-*`, whole model equal). Exact products only, never «similar» ones. Read once a day, honest user agent; a shop that refuses is skipped, never worked around.
- A site price changes ONLY when he ticks «اعتمد», or when he himself ticks automatic for a section (then only changes up to 25% and never below cost). Purchase prices and supplier discounts stay in the private sheet: never in the repo, the shop sheet or on the site.

## Owner's orders screen (`#desk` «طلبات العملاء», Ahmed 2026-12-27, i715259)
- All orders by stage with the next step in one tap, payments, call / WhatsApp, lines, and sums (today, month, still owed). Linked from his account page. `vDesk()`/`dskCard()`/`dskSend()`; server: `kind:'desk'` (list, `all()` in `_orders.js`) and `kind:'desklines'`, both only after his Google sign-in is checked (`BOSS`). Every change goes through the same `kind:'stage'` call as «إدارة الطلب», so mails and the pay-first rule are the same; the private sheet stays the book.
- The amount typed there is what came in NOW (added to «المدفوع»); in the sheet and in «إدارة الطلب» the cell is the sum held.

## Shipping by governorate (Ahmed, 2026-12-27, i715260)
- Prices: shop sheet, tab «الشحن» (sheetId 84): A governorate, B price (empty = «بالاتفاق», 0 = free), D what always ships «بالاتفاق» (a section's name, or the first word of a product's name). Wire rolls above about 15 kg in all are «بالاتفاق» too (`shipBig`, `SHKG`). He approved 100 / 110 / 120 / 135 / 150 as a start, until a courier's written offer (Bosta: 20 kg limit) replaces them.
- The delivery is one more line of the order: id `ship-<index in SGOV>-<price or x>` (`ordItems()`, `shipProd()`), so invoice, mails, orders book and order link show it by themselves; x = agreed on WhatsApp, price 0. SGOV is the same list in `index.html` and `api/_orders.js`: never reorder it.
- The governorate must be chosen (not for orders of services only), is remembered on the device and is put before the address. Discount codes never cut the delivery (page and `add()`).
- `payable()`: an order is paid online at once only with a delivery line at the sheet's price; «بالاتفاق» waits. Such orders carry a red note on `#desk`: he opens the invoice, «تعديل كفاتورة نهائية», types the price.

## Shipping with Bosta and inDrive (Ahmed, 2026-12-28, i715264)
- `api/_bosta.js`, called from `api/invoice.js` (`kind:'bosta'`, owner only: form, areas, send, awb, list, news). Key: private sheet, «إعدادات خاصة» B9, Read/Write (cannot delete, so cancelling is done in Bosta's dashboard). Never in chat or repo. Docs: docs.bosta.co/api. Check: `GET /api/invoice?bosta=1` → key, place (a pickup address exists).
- Nothing goes to Bosta by itself: he presses «ابعت لبوسطة» on `#desk`, checks the form, confirms. Real shipments cost money: never create one as a test. The pay-first rule holds. The unique reference `<order>-<n>` makes Bosta refuse a double press.
- Log: private tab «شحنات بوسطة» (sheetId 85), one row per shipment (an order may have several). Hidden I, J = state code, last look.
- News: Bosta calls `/api/invoice?hook=bosta` (address sent with every shipment); only the number is read, `refresh()` asks Bosta. State 41 → «خرج للتوصيل», all delivered (45) → «اتسلّم», through `kind:'stage'`; trouble and collected cash are mailed to him. Opening `#desk` also asks about shipments silent for two hours. «المدفوع» is never filled by itself.
- Bosta: 20 kg and 10,000 EGP at most per shipment; his plan's Cairo/Giza prices before 14% VAT: 102 / 108 / 113 / 119 / 207 / 595 by size; paid out weekly on Wednesday; 1% on cash above 2,000.
- inDrive has no API for Egypt that we know of: its button makes a text to paste in the app («الشحن» / Freight; its couriers take only 20 kg and 100 USD).
- He ships from several places (warehouses, downtown, October, suppliers; Ahmed, 2026-12-28, i715265): every shipment has «المندوب يستلم من أنهي مخزن», read live from his pickup places at Bosta (`places()`, sent as `businessLocationId`, written in column K of the log). He adds or changes places in Bosta's dashboard, not on the site.
