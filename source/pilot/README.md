# Keoyet back end

One Cloudflare Worker serves the buyer intake API, the private supplier desk and research access. It uses one D1 database, one private R2 bucket and Cloudflare Access for sign-in.

| Path                                        | Who can use it                             |
| ------------------------------------------- | ------------------------------------------ |
| `POST /api/requests`                        | Anyone, limited to 10 a minute per address |
| `/buyer`, `/api/buyer`                      | Holder of one buyer page's private link    |
| `/pilot`, `/api/pilot`, `/api/attachment/*` | The owner, after signing in                |
| `GET /api/research`, `POST /api/quotes`     | Claude's own jobs, with `RESEARCH_TOKEN`   |
| `POST /api/research`                        | Holder of a request's one-use key          |

`worker.ts` verifies the signed Access token on every request and passes the email to the handlers. It drops any identity header a caller sends. Without the Access settings nobody can sign in.

## Work on it

See [AGENTS.md](../../AGENTS.md) for the commands. `npm run build` creates the files that ship, and the API and browser tests run those same files with real signed tokens and isolated storage. `scripts/local.mjs` starts them, and `npm run dev` adds the practice request from `app/pilot/sample.ts` through the real intake and research routes. No production data or credentials are needed.

## Release

A push to main runs the checks, releases the back end with `scripts/deploy.mjs`, and publishes the site only after the back end passes. The script creates the database, bucket and sign-in rule if they are missing, applies new migrations, releases the Worker, and checks `/version.txt`, `/api/pilot` (`401`), `/pilot` sign-in redirect, `/api/health`, and one marked `TEST ONLY` intake request (which it deletes right after). If a check fails and no D1 migration was applied, it rolls the Worker back automatically. Missing `CLOUDFLARE_API_TOKEN` or `PILOT_OWNER_EMAIL` fails the release. It is safe to rerun.

| GitHub Actions secret  | Purpose                                                                                                                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN` | Releases. Limit it to one account with Edit on Workers Scripts, D1, Workers R2 Storage, Access: Apps and Policies, and Access: Organizations, Identity Providers, and Groups, plus Read on Account Settings |
| `PILOT_OWNER_EMAIL`    | The one address that can sign in                                                                                                                                                                            |
| `RESEARCH_TOKEN`       | Optional. At least 32 random characters. Save the same value in the Claude environment as a network secret for the service address                                                                          |

Changing the owner means changing both `PILOT_OWNER_EMAIL` and the "Keoyet owner" policy in Cloudflare Access.

To roll back, revert the pull request. Migrations only go forward. Never edit an applied one.

The free plan allows 10 ms of processor time per request. The inbox reads every request's research, including photos, so watch that limit as requests grow. If it is reached, load photos separately before paying for a larger plan.

To check the live intake, run the "Verify and deploy" workflow by hand. It sends one request marked TEST ONLY, which never starts supplier research.

The service address appears in `source/build.mjs`, `site/pilot/index.html`, `source/pages.test.mjs`, and here in `scripts/dev.mjs`, `scripts/smoke.mjs` and `operations/research_io.py`.

## How the desk works

A request moves through three steps, and each supplier has one place.

1. **Request.** The items and what the buyer still has to answer.
2. **Suppliers.** One list, grouped by who has to act next. Open a supplier to write to them or add their reply.
3. **Buyer.** Prices side by side, then the document to send.

`deskSuppliers` in `lib/followup.ts` builds the list from research, suppliers the owner added (`Match` entries hold their items) and suppliers from earlier requests. `nextMessage` picks the draft. The first message is only a price question, because shops did not answer a long one. Until a price is saved, the follow-up asks the same thing again. Once it is saved, one second message asks for whatever is still missing: VAT, delivery, payment and warranty, plus certificates when the supplier is not confirmed on the register. It also asks whether they can give a VAT invoice, because a registered sole proprietor can be a small taxpayer who cannot.

The price request (`draftInquiry` in `lib/research.ts`) gives the goods, total quantity and short specifications, then asks if they have it, the price of one, and a photo and price of anything similar. It says that it is not an order. Items named `Goods, Place` with the same unit and specifications become one product with a quantity for each place, when the place is in the request's delivery. The supplier gives one unit price. The second message asks for a delivery cost for each place.

Each item a supplier covers has its own row. It says whether the buyer requires a logo or printing, did not ask, or never mentioned it. Until the owner answers in step 1, the words of the request decide (`artworkFor` in `lib/shortlist.ts`). "Price with a logo" records our own assumption for this one supplier in a `Logo` entry, for shops that only sell printed goods. Messages then say "with logo printing" or "no logo" beside each item, and a price given on that assumption tells the buyer so. Untick a row to write about the others only. "They can’t supply this" takes one item off, with its price, and "Put back" undoes it. Both save a `Match` entry.

"Mark as closed" takes a business that stopped trading off the list in every request, and out of the buyer document. It saves a `Closed` entry for the supplier name, and "Open again" saves another. It is separate from registration, because the register keeps companies that have shut. "Not a great fit" does the same for this request only, with a `Fit` entry that keeps the item names, and "Put back" undoes it. An optional tap afterwards saves why. These marks, and registrations the owner set, are the owner's judgement as data: `GET /api/research` hands them to research. Other requests can still use the supplier. Research is told not to suggest it again for the same item. It is also told to skip closed names and shops the map shows as closed.

Most small shops publish only a phone number. "Call" dials it, and "Telegram" opens the username or, without one, the chat for that number. The link works only if the shop uses Telegram on that number and lets people find it, so call when it fails. Office lines get "Call" only.

A voice note attached to a reply can be played and turned into Khmer text on the device ("Write it down", `app/pilot/listen.tsx` and `lib/speech/listen.mjs`). The text is a draft: in our test on clear public recordings about 3 numbers in 10 were wrong, mostly dropped zeros. So the desk never fills a price from it, marks the price as spoken, and saves the recording with the reply. Ask for the price in writing. It uses Kiri ASR Small (Apache 2.0). Kiri ASR Medium is non-commercial, so do not switch without a licence.

"Add their reply" saves the words, files, prices and papers in one `POST /api/pilot`. The extra entries go in `also`, and all are saved or none. The desk no longer writes `Price record` or `For review` entries, but old ones stay valid and show in the history and in All suppliers.

All suppliers also shows the supplier book: shops known from outside any request, saved by the helper's "book" action into the `suppliers` table. A new request lists the ones that sell the same goods first, best repliers first, so nobody searches for them again. Goods match on the item's name or terms, never on the category alone.

## Quotes Claude saves

Suppliers answer in chats, PDFs and voice notes, and nobody types those into a form. So Claude reads the reply and saves it with the helper's "quote" action (`operations/quotes.md`), through `POST /api/quotes`: the words, the original files, and a price for each item.

- **It can only add a reply** for a supplier already on the request. Sending the same reply again saves nothing.
- **Every price waits for the owner.** It is marked `unchecked` and hidden from the buyer. In step 3 the owner opens the original beside it and presses "Price is right", or corrects it with "Add their reply". Saving other words does not count as a check. A newer reading waits again.
- **What differs is part of the price.** `differs` says how the goods differ from the request. The buyer sees it beside the price.
- **A supplier can price several models of one item.** Each model is its own `Offer` entry with a `model` name, and the newest price of each counts. A price without a model stands for all the supplier has for that item, so a newer price, with or without a model, replaces it. `facts` holds up to 8 "Name: value" lines. The same names line up side by side, and a missing one shows as "Not stated".
- **The buyer chooses by code.** The document has one table for each item: a column for each option (4A, 4B), five across at most, and a row for each fact. `pick` is our suggestion and why; the newest one for an item stands. "Leave out" keeps one model from the buyer. Several models from one shop still count as one supplier.
- **Unknown stays unknown.** A missing VAT, delivery or payment answer is a gap to ask about, never a guess or a zero.

Step 3 opens with where prices stand: how many items have one, which have none, and what the lowest add up to. "Lowest" compares dollar prices for the full quantity only. It is not a recommendation.

## The buyer's page

A buyer answers a few questions on one private link, with no sign-in. Rules are in `lib/buyer.ts`, screens in `app/buyer`.

- **Making it.** In step 3 the owner opens a page file, sees the page as the buyer will, and presses "Make it live". The file is JSON in the shape of `pageFile`: words in Khmer and English, and photos as JPEG data. In each question the first option is our guess. The words and photos are the buyer's private data, so page files never go in Git.
- **The link.** 244 random bits after the `#`, so the key stays out of server logs, link previews and other sites. Whoever has the link can read and answer. "Replace it" keeps the link. "Switch off" closes it for good; a new page gets a new one.
- **What it shows.** Only the fields `buyerView` picks, plus a count for each item: suppliers found, asked, or prices ready under the same rule as the buyer document. Never a supplier's name, a price or a note.
- **Answers.** Each send is one `Answer` entry, written only by the buyer's page. The newest wins. A skipped question keeps our guess and says it is not confirmed. An answer belongs to the page it was given on, so replacing the page asks again. Answers do not change the request or its items. The owner does that.

## Supplier papers, offers and the buyer document

Papers and offers are entries in `pilot_updates`, like every other supplier event, so they need no migration. `lib/shortlist.ts` holds all the rules and has no storage or framework code.

- A supplier counts toward the three only with business registration (on the register, or a certificate) and a written offer that covers quantity, VAT, delivery and payment. One that is not on the register also needs a current patent tax certificate and a known VAT status. Several models from one supplier count once. Any other supplier shows its gaps.
- Registration is required unless the owner chooses "Not required" under "Update answers" in step 1, for buyers who also buy from family businesses. Then no supplier is asked for certificates, and a written, checked price reaches the buyer with "Not confirmed as registered" beside it. A registration marked as a problem stays hidden. The choice belongs to one request (`anyShop` in its `Brief` entry).
- `Received` and `Checked` need a saved file for the same supplier, paper and year. `Checked` also records the date and method, and the buyer sees both.
- The registration badge comes from research. "Correct registration" saves the owner's own finding as a `pilot_updates` entry, with how they know. It outranks research for the same supplier name in every request, and new research never changes it. A supplier confirmed on the register, by research or by the owner, is never asked for certificates, and its written price goes to the buyer. The document shows the register number, and lists a patent or VAT certificate nobody has seen as still open.
- "VAT invoice likely" is a forecast: the register name ends in Co., Ltd. or similar, and a company must register for VAT. Everyone else shows "Ask about VAT", because a sole owner may be a small taxpayer. No public VAT lookup exists. The VAT certificate, once saved, replaces the forecast. The buyer never sees it.
- Before marking a certificate Checked, scan its QR code. A certificate of incorporation must open on exactly `verify.gov.kh`; those issued before August 2024 may have no code. Check patent tax and VAT certificates in the tax department's GDT Check & Track app. Compare the name and number shown there with the paper, and record the method.
- Last year's patent tax certificate counts until 31 March, the end of the renewal period, and is marked as due. Confirm this reading with a pilot buyer.
- An offer belongs to one line of the item list. Rewording that item, or saving that the supplier cannot supply, takes it out of the comparison. New research never does.
- Each price in step 3 stands beside its photo and its proof: the seconds of the voice note, or the part of the message, where it was given. They are `Proof` entries, so adding one never touches the price or its check. A proof names the amount it proves and disappears when the price changes. "How we got this price" lists every message, reply and change, as saved. Pictures and sound open in place; any other file is a download.
- New research adds suppliers and never removes one (`addResearch` in `lib/research.ts`). Every change to a list first copies the old one to `research_copies`, and "Earlier versions" in step 1 brings one back. Send any new write to a report through `change` in the research route, so it is copied too.
- **Does it do the job.** Each item can hold its `job`: what it is for and up to four needs, each with a reason and the question that settles it. A `Proof` entry says which needs one option meets and why. A need nobody has settled is shown as open. It is not asked by itself: a question goes to the supplier only when it is written in the proof's "ask". Options that fail a need go last, whatever they cost. Rewording an item clears its job.
- The buyer document shows written offers with the supplier's contact, from registered suppliers unless the request does not require it. It includes the photo of each option, and never notes, proof, file names or source links. The browser prints it to PDF, which keeps Khmer text correct without a PDF library.

Files are sent to `POST /api/pilot` as a form with the entry JSON in `update` and up to 20 `file` parts, 25 MB in all. The server refuses only empty files and programs, stores them privately and adds them to the entry. Research jobs cannot read them.

## Quote-ready check, supplier memory and follow-up

`lib/followup.ts` holds these rules. They read the same `pilot_updates` entries, so they need no migration.

- **Quote-ready check (Request).** A request is ready when every item has a quantity, a clear picture and a logo answer, and the delivery place, date, payment terms, invoice recipient and open questions are settled. The answers are one `Brief` entry; the newest wins. An answer about an item lasts while the item keeps its name, and the open questions reopen after new research. An unready request can still go to suppliers. The desk names what is missing, so the owner can tell the buyer what each price assumes, and suppliers are asked to quote the closest thing they have.
- **Supplier memory.** Reply counts come from logged messages and replies, across every request except those marked TEST ONLY. An unanswered message counts against a supplier after two days. Earlier suppliers appear on a new request when an item name or search term is the same.
- **Saved papers** count on a new request only after the owner confirms it is the same business and that it agrees. This saves a `Reuse` entry. Two shops can share a name, so never make this automatic.
- **Follow-up.** Shows who was asked, what is missing and whose turn it is. It drafts the reminder in Khmer or English. While a question about the goods is open, it asks only that, a photo and the typed price; terms and papers follow. It also drafts a message asking the supplier to confirm a price given by phone. Nothing is sent automatically.
- **Buyer email.** Lists written offers item by item under the same rule as the buyer document.

## Supplier voice messages

The default Create MP3 action runs in a browser worker. It requires no key. On first use it downloads the selected public voice (about 115 MB for Khmer or 64 MB for English) and verifies the model before use. Only the model is cached when storage allows. The worker processes text locally and releases the recording when the draft changes or the panel closes. The optional Azure action is separate and only appears when configured. Confirm outreach manually after sending.

The build copies the modules, runtime and notices to `dist/client/voice-v1/`. Do not commit models, generated audio or dependencies. See lib/speech/credits.txt for voice sources and licenses.

Smoke test the practice case in Suppliers. Open Voice, create an MP3, check the amount and language in the player and download it. Switch languages, verify that the old audio disappears and repeat. Check that Cancel stops generation and that exporting a file alone never logs an inquiry as sent.
