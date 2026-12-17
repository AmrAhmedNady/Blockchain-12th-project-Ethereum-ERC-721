# GearLoop: Peer-to-Peer Equipment Rentals on ERC-721

GearLoop is a decentralized marketplace where anyone can rent out equipment they rarely use (cameras, drones, oscilloscopes, VR headsets, 3D printers…) and anyone else can rent it without a middleman holding the money.

- Every item is an **ERC-721 NFT** owned by its lister. The NFT carries the listing terms and fully on-chain metadata.
- A rental grants the renter a time-limited **ERC-4907 "user" role** (`userOf` / `userExpires`) while the owner keeps the NFT.
- Rent and a refundable security deposit are locked in **escrow** inside the contract until the rental is settled.
- Late fees, damage claims, disputes, deadlines and defaults are all enforced by the contract. Payouts use the safe **pull-payment** pattern.
- Each renter builds an **on-chain reputation** (completed, late, damage claims, defaults) that every owner can see.

## Project structure

```
contracts/
  GearLoop.sol              Marketplace (ERC721URIStorage + ERC-4907 + Ownable + ReentrancyGuard + Pausable)
  IERC4907.sol              Rentable NFT standard interface
  test/MaliciousRenter.sol  Re-entrancy attacker used in tests
scripts/
  deploy.js                 Deploys, seeds demo data on localhost, exports ABI to the frontend
  demo-lifecycle.js         Console demo showing how every transaction changes state
  smoke.js                  Reads the deployed contract and checks solvency
test/GearLoop.test.js       37 tests (valid + invalid scenarios, multiple users)
frontend/                   React 19 + Vite + Tailwind v4 + ethers v6 DApp
```

## Quick start (local)

Requires Node 18+ and MetaMask.

```bash
npm install
cd frontend && npm install && cd ..

npm run compile
npm test                    # 37 passing

# terminal 1
npm run node                # Hardhat node on http://127.0.0.1:8545 (chainId 31337)

# terminal 2
npm run deploy:local        # deploys + seeds 8 items in different rental stages
npm run smoke               # optional: prints on-chain state and solvency
cd frontend && npm run dev  # http://localhost:5173
```

MetaMask setup: add the network `http://127.0.0.1:8545`, chain ID `31337`, then import these Hardhat test accounts (their private keys are printed by `npm run node`):

| Account | Role in the seed data |
|---|---|
| #0 `0xf39F…2266` | Platform admin (contract owner, arbiter) |
| #1 `0x7099…79C8` | Alice: owns #1 #2 #3 #7, is renting #4 |
| #2 `0x3C44…93BC` | Bob: renter of #1, disputing a claim on #6 |
| #3 `0x90F7…b906` | Carol: owns #4 #5 #6 #8, must inspect #5 |

> **Troubleshooting (local chain only).** Each `npm run node` starts a brand-new chain. Two things the app fixes automatically:
> - *Nonce too high*: MetaMask still counts transactions from the old chain. The app re-syncs the nonce and asks you to confirm again. Alternatively use MetaMask → Settings → Advanced → **Clear activity tab data**.
> - *0 ETH*: accounts that aren't Hardhat's pre-funded ones start empty. The app funds them with 100 test ETH before the first transaction (also available via the yellow banner or **Dev tools → Top up**).
>
> The admin account (#0) is the neutral arbiter and can't rent or list. Use a user account for marketplace actions.

The frontend works read-only without a wallet. A **Dev tools** panel (bottom-left, local only) can fast-forward chain time (+1h / +1d / +3d / +7d) to demo late fees and deadlines, and can top up your wallet to 100 ETH.

### Sepolia

Create `.env` with `SEPOLIA_RPC_URL` and `PRIVATE_KEY`, then run `npm run deploy:sepolia`. The script skips seeding on public networks and writes the address and deploy block into `frontend/src/abi/GearLoop.json`.

## How ERC-721 is used (not just deployed)

| ERC-721 feature | Role in GearLoop |
|---|---|
| `_safeMint` / `ownerOf` | Listing gear mints an NFT to the lister. `ownerOf` decides who controls the listing and who gets paid. |
| `tokenURI` (ERC721URIStorage) | Base64 JSON metadata (name, category, description, image) stored fully on-chain. |
| `transferFrom` / `safeTransferFrom` | Selling the NFT transfers the business: the new owner receives all future rent. |
| `_update` override | Transfers and burns are **blocked while any rental stage is open**, so the payee cannot change mid-rental. |
| `_burn` | Owners can retire idle gear. |
| ERC-4907 `userOf` / `userExpires` | The paying renter gets usage rights that expire automatically at the end of the rental. `setUser` is disabled so rights can only be obtained by paying through `rent()`. |
| `supportsInterface` | Advertises ERC-721, ERC-721 Metadata and ERC-4907 (`0xad092b5c`). |

## Rental state machine

```
             rent()                 returnGear()              confirmReturn(0)
  None ──────────────► Active ─────────────────► Returned ───────────────────► settled → None
   ▲                     │                         │  │ finalizeExpired() after 3 days (deposit released)
   │                     │ claimDefault()          │  └──────────────────────────► settled → None
   │                     │ (endsAt + 2 days)       │ confirmReturn(x>0), within 3 days
   │                     ▼                         ▼
   └──────────── defaulted, owner keeps       Claimed ── acceptClaim() / finalizeExpired() after 3 days ──► settled
                 rent + deposit, unlisted        │
                                                 │ disputeClaim() within 3 days
                                                 ▼
                                             Disputed ── resolveDispute(award ≤ claim) by admin ──► settled
```

When a rental settles (`_settle`):
- **Owner** receives `rentPaid − platformFee + deductions`.
- **Renter** receives `deposit − deductions`, where deductions are the late fee plus any accepted or awarded claim.
- **Platform** receives `platformFee`. This is a percentage of the rent only, snapshotted when the rental starts and capped at 10%.

All of these amounts are credited to `pendingWithdrawals` and claimed with `withdraw()`. The contract keeps the invariant `balance == totalEscrowed + totalPending + accruedFees`, which the tests and the admin console check.

**Late fee:** one daily rate per started day late, capped at the deposit.

## Smart contract API (GearLoop.sol)

| Who | Function | Rules |
|---|---|---|
| Anyone | `mintGear(name, category, uri, dailyRate, deposit, maxDays)` | not paused; name 1–64 bytes, category 1–32, rate > 0, maxDays 1–90 |
| Owner | `updateListing(id, rate, deposit, maxDays, listed)`, `updateTokenURI`, `burnGear` | only when no rental is open |
| Owner | `confirmReturn(id, claim)` | only during the 3-day inspection window; `lateFee + claim ≤ deposit` |
| Owner | `claimDefault(id)` | rental still active 2 days after `endsAt` |
| Renter | `rent(id, days)` payable | listed, not blocked, not own gear, `msg.value == rate·days + deposit` |
| Renter | `returnGear`, `acceptClaim`, `disputeClaim` | `disputeClaim` only within 3 days of the claim |
| Anyone | `finalizeExpired(id)` | settles when the owner or renter misses a deadline |
| Anyone | `withdraw()` | pull payment, `nonReentrant` |
| Admin | `resolveDispute`, `setGearBlocked`, `setPlatformFee`, `withdrawFees`, `pause`, `unpause`, `transferOwnership` | `onlyOwner`. **Separation of duties:** the admin cannot mint, rent, own or receive gear (`notAdmin`, `_update`), and the role can only move to an account with no gear and no open rentals. `renounceOwnership` is disabled |
| Views | `getGear`, `getAllGear`, `quoteRent`, `currentLateFee`, `getReputation`, `userOf`, `userExpires`, `totalMinted` | |

Events cover the whole lifecycle: `GearMinted`, `ListingUpdated`, `GearRented`, `UpdateUser`, `GearReturned`, `DamageClaimed`, `ClaimDisputed`, `DisputeResolved`, `RentalSettled`, `RentalDefaulted`, `GearBlocked`, `GearBurned`, `Withdrawn`, `PlatformFeeUpdated` and `FeesWithdrawn`. The frontend activity feed is built from these events.

**Security:** checks-effects-interactions, `ReentrancyGuard`, pull payments, Pausable (pausing never blocks returns, settlements or withdrawals), fee cap, exact-payment checks, and an escrow solvency invariant.

## Frontend

| Page | What it does |
|---|---|
| **Explore** | Hero, live platform stats, search, category chips, sort, "available only" filter, gear cards with live countdowns |
| **Gear detail** | Generated NFT art, on-chain details (`ownerOf`, `userOf`, `userExpires`, `tokenURI`), a role- and state-aware action panel (rent with cost breakdown, return with late-fee estimate, inspect/claim, accept/dispute, finalize, claim default, admin resolve), renter reputation, per-token history |
| **My rentals** | Open rentals, deposits in escrow, withdrawable balance, your reputation and history |
| **My gear** | Minting with live preview, a "needs attention" queue, earnings, withdraw; edit, transfer and burn on the detail page |
| **Activity** | Filterable feed of every contract event, with a "involving me" toggle |
| **Admin** | Solvency check, pause/resume, fee update, fee withdrawal, dispute queue with a split slider, moderation |

Architecture:
- `MarketContext` polls the chain every 8 seconds through a read-only RPC provider and loads events incrementally.
- `WalletContext` wraps MetaMask: connect, switch account, switch network, and disconnect.
- `TxContext` runs every transaction with toasts (pending → confirmed / readable error) and refreshes afterwards.

## Requirements mapping (course brief)

| Requirement | Where |
|---|---|
| Smart contract: core logic, state variables, data structures, validation, access control | `GearLoop.sol`: structs `Gear`, `Rental`, `UserInfo`, `Reputation`; enum `RentalStatus`; mappings; `require` checks; `onlyGearOwner`, renter checks, `onlyOwner` |
| ERC standard meaningfully integrated (ERC-721) | Ownership = payee, on-chain `tokenURI`, transfer lock during rentals, burn, ERC-4907 user rights (see table above) |
| Deployment in an Ethereum dev environment | Hardhat local node + `scripts/deploy.js`; Sepolia config included |
| Interaction and state changes | `npm run demo` prints `ownerOf`, `userOf`, status, escrow and balances after each tx; the frontend shows the same live |
| Frontend connected to the contract | React + ethers v6 DApp in `frontend/` |
| Testing with valid and invalid scenarios, multiple users | `test/GearLoop.test.js`: 37 tests with admin, Alice, Bob, Carol and an attacker contract |

## Demo script (≈ 7 minutes)

1. `npm test`: show 37 passing, including reverts, the re-entrancy test and the solvency invariant.
2. `npm run demo`: walk through how every transaction changes `ownerOf`, `userOf`, escrow and balances.
3. Frontend as **Alice**: list a new item (show the preview and on-chain metadata), then open it to show `ownerOf` and `tokenURI`.
4. Switch to **Bob**: rent it for 3 days and show `userOf = Bob`. Alice's Transfer/Burn controls disappear because the contract locks the NFT during rentals (covered by tests).
5. Dev tools **+3d** → the card shows *Overdue*. As Bob, return it and see the automatic late fee.
6. As **Alice**, inspect → file a damage claim. As **Bob**, dispute it.
7. As **Admin**, open the dispute queue → resolve with a 50% split. The solvency banner stays green.
8. As Alice and Bob, withdraw. Show the Activity feed and Bob's updated reputation.
