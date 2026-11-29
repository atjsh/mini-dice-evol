# Mini Dice Evolution · demo

A working prototype of [MD-0009](../proposals/0009-game-screen.md) to [MD-0012](../proposals/0012-languages-and-currency.md), published at **[atjsh.github.io/mini-dice-evol](https://atjsh.github.io/mini-dice-evol/)** by [`.github/workflows/pages.yml`](../.github/workflows/pages.yml).

It uses the rewrite's web stack at the same pinned versions as `mini-dice` (React 19, Vite 8 with the React Compiler, TanStack Router, Tailwind 4, three.js with react-three-fiber, GSAP, es-toolkit, intl-messageformat), but builds with plain pnpm instead of Bazel. No server: [`src/mock/`](src/mock/) stands in for Intake and Seoul.

| Path                                       | What                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| [`src/dice/`](src/dice/)                   | The dice engine: effects as data, the pure sampler, steering, device tiers                     |
| [`src/dice/stage/`](src/dice/stage/)       | The 3D stage (react-three-fiber), the 2D fallback, gestures                                    |
| [`src/i18n/`](src/i18n/), [`i18n/`](i18n/) | ICU catalogs, following the device's language, units and display currency                      |
| [`src/routes/`](src/routes/)               | One page per proposal, plus `#/frames` for frozen golden frames                                |
| [`src/ui-kit/`](src/ui-kit/)               | `mini-dice`'s shadcn components and theme (`base-rhea`, neutral), copied unchanged             |
| [`tests/`](tests/)                         | `node --test`: every effect lands on all 36 face pairs at every reply time; currency; catalogs |

```sh
pnpm install
pnpm dev        # http://localhost:5173/mini-dice-evol/
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```
