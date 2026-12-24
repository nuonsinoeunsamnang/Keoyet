# Keoyet

Keoyet finds registered suppliers in Cambodia, asks for their papers and prices, and puts the quotes on one page for the buyer.

- **[keoyet.com](https://keoyet.com)**: the public site, where a buyer sends a list in Khmer or English. GitHub Pages serves it.
- **[The desk](https://keoyet.com/pilot/)**: the private inbox where the owner works through requests. One Cloudflare Worker serves it and the API.

## Start

```
npm ci
npm run dev
```

This opens the site and a signed-in desk with practice data at http://localhost:8787. It needs no accounts or keys.

Read [AGENTS.md](AGENTS.md) before changing anything, whether you are a person or an agent. [source/pilot/README.md](source/pilot/README.md) covers the back end.

This repository is public. Keep buyer records, documents, credentials and production settings out of it.
