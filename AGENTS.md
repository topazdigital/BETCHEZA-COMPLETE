<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Canonical code source

- Repository: `topazdigital/BETCHEZA-COMPLETE` on GitHub.
- Branch: `main`.
- Live site: https://betcheza.co.ke

Always fetch the latest `main` before you change code:

```bash
git fetch --depth=1 --force upstream main:refs/remotes/upstream/main
git reset --hard upstream/main
```

Rules:

1. Never start from an old commit or a cached local branch.
2. Commit `e755ea1` and older commits are out of date. They use a fixed
   left sidebar. The live site uses the top navbar and no fixed sidebar.
3. Before editing, confirm that `app/(main)/layout.tsx` has the top header
   with `Home`, `Today's Tips`, `Matches`, `Tipsters`, `Statistics`,
   `Competitions` and `More`, and no fixed `<aside>` navigation.
4. If the layout shows a sidebar, stop. Fetch `main` again and reset.
5. The challenges page is `app/(main)/challenges/page.tsx`. Keep it on the
   current layout and the current bot-challenge logic in
   `lib/challenges-store.ts`.
