# Kiln

Borrow dollars with one Cardano signature. Your collateral stays on Cardano.

Kiln lets someone who holds ADA borrow USDC without selling it. You lock tADA in a Cardano contract and receive the loan as USDC on Ethereum Sepolia, or as USDCx on Cardano. A service called the Solver sees the lock, borrows the USDC on Aave against its own collateral, and delivers it to you. If it never delivers, you take your tADA back after a deadline.

This is a testnet project built for the Cardano DevEx Hackathon 2026. It runs on Cardano Preprod and Ethereum Sepolia only, and it is not audited.

- **Live demo:** https://kiln-devx-2026.vercel.app (simulated, see below). Click **Try with a demo wallet**. The first visit after a quiet spell can take up to a minute while the free Solver wakes up.
- **Pitch:** [pitch/Kiln_Pitch_DevX2026.pdf](pitch/Kiln_Pitch_DevX2026.pdf). If we are not invited to present, this PDF is our pitch.
- **Three-minute walkthrough:** [docs/demo.md](docs/demo.md)

## Team

| Name | Role |
|---|---|
| Leo | Frontend, product |
| Daft | On-chain (Aiken), off-chain (MeshJS) |
| Martin | Solver |

## How it works

1. **Choose a loan.** Enter an amount (up to 100 USDC) and where you want it: USDC on Sepolia or USDCx on Cardano Preprod. Optionally, an AI model suggests how much extra collateral to add for your risk level.
2. **Check the risk.** Kiln shows the collateral, the fees and the ADA price at which the loan would be liquidated.
3. **Sign once.** One Cardano transaction locks your tADA and mints a receipt token. The receipt's name is a hash of the loan terms, so the lock is bound to exactly what you agreed to.
4. **Get paid.** The Solver borrows USDC on Aave V3 (Sepolia) and sends it to your address, or bridges it to Cardano as USDCx through Circle xReserve.
5. **Stay protected.** If ADA falls, a reserve you set aside can top up your collateral once. If the Solver does not deliver, you refund your tADA after the deadline, even while new loans are paused.

## Preprod deployment

| | Value |
|---|---|
| Kiln script address (locks) | [`addr_test1wrtlgznt5324crzm6p36zxz4un3vfm67n9xp69ludprykxszvewgm`](https://preprod.cardanoscan.io/address/addr_test1wrtlgznt5324crzm6p36zxz4un3vfm67n9xp69ludprykxszvewgm) |
| Kiln Policy ID (receipt tokens) | [`d7f40a6ba4555c0c5bd063a11855e4e2c4ef5e994c1d17fc68464b1a`](https://preprod.cardanoscan.io/tokenPolicy/d7f40a6ba4555c0c5bd063a11855e4e2c4ef5e994c1d17fc68464b1a) |
| Reserve script address (top-ups) | [`addr_test1wpprs4fwzkhu3rq9eqe202d66j20mjr8q8zqwm69wcwkpqslxxkyy`](https://preprod.cardanoscan.io/address/addr_test1wpprs4fwzkhu3rq9eqe202d66j20mjr8q8zqwm69wcwkpqslxxkyy) |
| Fee address | [`addr_test1vqwc08gpl748hzq5x6lh8l5vqesg49qg0dlkyla04r7eg8c3y3ys7`](https://preprod.cardanoscan.io/address/addr_test1vqwc08gpl748hzq5x6lh8l5vqesg49qg0dlkyla04r7eg8c3y3ys7) |
| Settings Policy ID (pause switch, contracts-library) | [`0d43b98074c7b5f3b579cdcdd9b358117a7dd7d7cd17ddfcc24106f8`](https://preprod.cardanoscan.io/tokenPolicy/0d43b98074c7b5f3b579cdcdd9b358117a7dd7d7cd17ddfcc24106f8) |
| Settings address | [`addr_test1wqx58wvqwnrmtua408xumkdntqgh5lwh6lx30h0ucfqsd7qymqs5g`](https://preprod.cardanoscan.io/address/addr_test1wqx58wvqwnrmtua408xumkdntqgh5lwh6lx30h0ucfqsd7qymqs5g) |

The Kiln validator is one script with a spend handler and a mint handler, so its address and its Policy ID share one hash. Example transactions: a [lock](https://preprod.cardanoscan.io/transaction/8a1f7056317bb077606a859157dd8da9e6c3059e0529c95945cdc2bf678f21b5), a [reserve top-up](https://preprod.cardanoscan.io/transaction/82ca60da8d7bdea31b2fd3b4be4cfc919052da58828e8f8c75cd2913bd805d19) and the [Settings launch](https://preprod.cardanoscan.io/transaction/eedd07e2f810b2dcecb1e3f96756a0b9932f878362d42bad05d1cd3d6d5c262f).

The values come from [`deployments/preprod.json`](deployments/preprod.json), except the reserve address, which is derived from the Kiln Policy ID and the Solver's key. Applying the deployment's parameters to the committed `blueprint/plutus.json` gives the same Policy ID and addresses, so the scripts on Preprod are the code on main.

## Run it

You need [Node.js 22](https://nodejs.org) (22.13 or later), [just](https://just.systems) and [Aiken v1.1.24](https://aiken-lang.org). The devnet test also uses [Yaci DevKit](https://devkit.yaci.xyz) (`npm install -g @bloxbean/yaci-devkit`); without it, that one test is skipped.

```bash
just build    # every component; the on-chain part first, so the blueprint exists
just test     # every component's tests, then a smoke test on a local devnet
```

Then start the app in two terminals:

```bash
just solver-mock    # the Solver API on :8787; orders advance on a timer, no keys needed
just frontend       # the web app on http://localhost:3000
```

Open http://localhost:3000 and click **Try with a demo wallet**.

**To lock real tADA on Preprod**, set `NEXT_PUBLIC_USE_TX_STUB=0` in `frontend/.env.local`, restart `just frontend`, and connect a CIP-30 wallet such as Lace or Eternl on Preprod. The lock goes to the deployment above. The mock Solver still simulates the borrow and the delivery; the real Solver needs `MOCK=0` and the Sepolia settings in `solver/.env.local`.

The command-line tool in `off-chain/` drives the contract directly (`lock`, `refund`, `locks`, `pause`, `unpause`). List its commands with `just -f off-chain/Justfile --list`.

## Configuration

Each component reads its own `.env.local`, which git ignores. Copy the `.env.example` next to it and fill in what you need. Use testnet keys only, and never commit `.env.local`.

| File | Committed | What it holds |
|---|---|---|
| `.env` | Yes | `CARDANO_NETWORK=preprod`, plus connection details that `just -f devnet/Justfile dev` writes for a local devnet. Leave the rest blank. |
| `off-chain/.env.example` | Template | `MNEMONIC` of a throwaway test wallet. `DEMETER_API_KEY` only when no local devnet runs. `ADA_USD_PRICE` for the fee. |
| `solver/.env.example` | Template | `MOCK=1` by default. `PORT`, `HOST` and `CORS_ORIGINS` for hosting. Loan limits. Real mode needs `SEPOLIA_RPC_URL`, `SOLVER_EVM_PRIVATE_KEY` (a testnet wallet) and `XRESERVE_FEE_USDC`. `DEMETER_API_KEY` is optional; without it the Solver reads Koios. |
| `frontend/.env.example` | Template | `NEXT_PUBLIC_SOLVER_URL`, `NEXT_PUBLIC_USE_TX_STUB` (1 simulated, 0 real signing), `NEXT_PUBLIC_CARDANO_NETWORK`, an optional `NEXT_PUBLIC_CARDANO_PROVIDER_URL`. Server-side only: `SEPOLIA_RPC_URL` and the optional `DEEPSEEK_API_KEY`. |
| `demos/wallet-agent/.env.example` | Template | `DEEPSEEK_API_KEY` and `KILN_DSH_PYTHON` for the standalone wallet-agent demo. |

Values that start with `NEXT_PUBLIC_` end up in the browser, so put only public testnet values in them.

## What runs and what is simulated

| Part | Status | Evidence |
|---|---|---|
| Lock tADA and mint the receipt | Runs on Preprod | [Lock address](https://preprod.cardanoscan.io/address/addr_test1wrtlgznt5324crzm6p36zxz4un3vfm67n9xp69ludprykxszvewgm): 6 locks so far |
| Reserve top-up, once per loan | Runs on Preprod | 6 top-ups at the same address |
| Pause switch (contracts-library Settings) | Runs on Preprod; paused locks fail in the tests | [Settings launch](https://preprod.cardanoscan.io/transaction/eedd07e2f810b2dcecb1e3f96756a0b9932f878362d42bad05d1cd3d6d5c262f) |
| Refund after the deadline | Runs on a local devnet (`just test-integration`); not yet run on Preprod | `devnet/`, `off-chain/` tests |
| Close and liquidate | Not built: the validator rejects both | [`on-chain/validators/kiln.ak`](on-chain/validators/kiln.ak) |
| Solver borrows on Aave and pays USDC on Sepolia | Ran once end to end with 25 USDC, against a separate Preprod test deployment | [Aave borrow](https://sepolia.etherscan.io/tx/0xf0c86d5cc2d8df15374b42ca09e905248b5c9fb95c7164e5d1f74f8486a14cce), [USDC transfer](https://sepolia.etherscan.io/tx/0x6b509bdbd64790106fc797192bdb8ea3695ec01ca582c98037c7f2ff007461e7), [run record](demos/wallet-agent/experiments/kiln-e2e.md) |
| USDCx delivery through Circle xReserve | In part: the deposit call ran on a local Sepolia fork, and the Preprod mint was matched for two existing public deposits (15 USDC in, 10 USDCx out). Kiln has not yet delivered USDCx end to end. | [Solver experiments](experiments/solver/README.md) |
| Smart Wallet funding (contracts-library) | Runs on Preprod in the wallet-agent demo | [Preprod record](demos/wallet-agent/experiments/preprod.md) |
| AI collateral suggestions | Real with a DeepSeek key; otherwise a built-in parser fills the form | `frontend/agent/` |
| Market comparison | Aave V3 Sepolia is read live; Liqwid is a mainnet reference; other markets are sample rows | `frontend/app/api/markets/` |
| ADA price | Fixed at $0.40; there is no oracle yet | `ADA_USD_PRICE` |
| Repayment | Simulated in the app | |
| The live demo site | Simulated: the lock is not signed (random hash) and the Solver runs in mock mode, so no funds move | [docs/deploy.md](docs/deploy.md) |

Not in this version: real repayment, close and liquidation, other collateral such as NIGHT or SNEK, other chains, and outside liquidity providers.

## Tools

| Used | For |
|---|---|
| [cardano-init](https://github.com/input-output-hk/cardano-init) | The project scaffold (our first commit), the `just` tasks and the shared `.env`. We picked Aiken, MeshJS and Yaci DevKit. |
| [contracts-library](https://github.com/input-output-hk/contracts-library) (pre-release) | Settings: the switch that pauses new locks, through its Aiken package and `@contracts-library/meshjs`. Smart Wallet: funding in the wallet-agent demo. |
| [Aiken](https://aiken-lang.org) v1.1.24 | The Kiln and reserve validators |
| [MeshJS](https://meshjs.dev) 2.0.1 | Transactions, in the command-line tool and in the web app |
| [Yaci DevKit](https://devkit.yaci.xyz) | A local devnet for the integration tests |
| [Koios](https://koios.rest), [Demeter](https://demeter.run) | Reading Preprod. Koios is the default; Demeter is optional. |
| Next.js 16, Tailwind 4 | The web app |
| Hono, viem, SQLite | The Solver's API, its Ethereum calls and its order log |
| DeepSeek | Optional collateral suggestions |

| Not used | Why |
|---|---|
| Tx3 | Experimental in cardano-init, and MeshJS already serves both the command-line tool and the web app. |
| Lucid Evolution, Blaze, Evolution SDK | One off-chain library was enough, and contracts-library ships MeshJS bindings. |
| Scalus, Plinth, Plutarch, Pebble | We write validators in Aiken, the language of contracts-library's on-chain package. |
| Kupo, Ogmios, Dolos, a Cardano node | Koios, Demeter and Yaci DevKit's indexer cover our reads, so we run no chain infrastructure. |
| Linear vesting (contracts-library) | A loan has no vesting schedule. |
| Event-triggered assets, CIP-113 (contracts-library) | Our receipt is a plain native token; it needs no transfer rules. |

## Acknowledgements

Input Output for cardano-init and contracts-library. The Aiken, MeshJS and Yaci DevKit teams. Aave for V3 on Sepolia. Circle for xReserve and USDCx. Koios and Demeter for Preprod access. DeepSeek for the model behind the suggestions. DefiLlama for the market data in our pitch.

## Repository

```
on-chain/      Aiken validators; `just build` writes blueprint/plutus.json
off-chain/     MeshJS transactions and the command-line tool
devnet/        Yaci DevKit local devnet
shared/        Types, Solver API and constants used by the other parts
solver/        The Solver service: watches locks, borrows on Aave, delivers
frontend/      The Next.js web app
deployments/   preprod.json: the deployed addresses and parameters
spec/          The protocol and Solver specifications
docs/          The demo walkthrough and the hosting guide
demos/         The standalone wallet-agent demo
experiments/   Solver experiments on forks and testnets
```

More detail: the protocol in [spec/kiln.md](spec/kiln.md), the Solver in [spec/solver.md](spec/solver.md), and hosting in [docs/deploy.md](docs/deploy.md). [AGENTS.md](AGENTS.md) holds conventions for AI coding assistants used during development; [CLAUDE.md](CLAUDE.md) imports it.
