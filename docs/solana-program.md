# Snowflakes on Solana

*Technical proposal 0.1 · 19 December 2026 · [Read the artist’s proposal](concept.md)*

## What the collector receives

The token starts with a picture of the seed. Four observations determine the growth. A viewer reads them, grows a crystal and exports a portrait and a 3D model. After the last observation the portrait can be replaced once, then the metadata is locked.

| Moment | What a visitor sees | What the proposed program accepts |
| --- | --- | --- |
| Seed | A small disc and a start time | One token, a fixed score and the address of the recorder |
| Each return | A changed outline, with the previous outlines still available | The next observation for a completed interval |
| Seal | The whole history, awaiting its portrait | No more weather changes |
| Publish | The still, model and history together | One final metadata address and digest |

**What exists today.** [Study 01](../prototype/edition/index.html) uses synthetic observations. The growth rules run in JavaScript. The studio renders the actual WebGPU field. LiteSVM executes the standard Solana token instructions locally and reads the resulting accounts back. The demonstration prepares the files before running the mint. It does not execute a custom Solana program, sample live blocks, wait a week or publish files. The label `fixture-01` identifies the rehearsal score. The disposable mint address is in the [receipt](../prototype/edition/receipt.json).

## Design choices and limits

- **Timing.** The first edition lasts seven days from minting. Proposed equal windows close after 42, 84, 126 and 168 hours. Anchor them to the mint’s Clock Unix timestamp and use half-open UTC intervals. A late submission still covers its original period. The program needs an incoming transaction to act (Solana Foundation, n.d.-a).
- **Location.** At minting the person confirms a nearby public weather station or city. Show what will be public before confirmation. Offer manual selection and discard exact device coordinates. Keep the chosen station fixed through travel and ownership changes. Its public identifier can still reveal an approximate location.
- **Weather.** A recorder retrieves observed temperature and relative humidity for each interval. Pin the provider, station, units, averaging rules and mapping version in a public manifest. Archive timestamped readings with quality flags. Missing coverage pauses the next report until the original period can be recovered. The recorder signs a digest of those records. A signature identifies the recorder but cannot establish meteorological accuracy.
- **Mapping.** Test mean temperature in hundredths of °C against Γ and mean relative humidity in hundredths of a percent against u. Both mappings are artistic calibrations. Ground-level humidity cannot be substituted directly for ice supersaturation. Choose and publish the curves, minimum data coverage and rounding rules before any public mint. No live feed or weather calibration is implemented yet.
- **Model.** Use the reservoir because a closed volume only takes its initial vapour setting. The sampled plate occupies a narrow range of habits. Reservoir runs can fill the box. In the merged solver baseline six of 30 preset runs were degenerate. See the [solver handoff](solver-handoff.md). Reject empty, nonfinite or wall-clipped final studies before public release. Preserve the score and label failed growth rather than resampling it.
- **Identity.** The mint distinguishes works. The trial deliberately shares one starting nucleus. Identical histories can yield identical forms. There is no unpredictable randomness claim. A shared season would need a common start time and weather account fixed before observations begin.
- **Preservation.** Store observations in the program account and the final files separately. A digest checks bytes. It neither keeps files online nor establishes a physically correct result. WebGPU output can vary across hardware. Postpone numerical checkpoint hashes until a versioned reference solver passes cross-machine tests.

## Program layout

Use Token-2022 for the rehearsal. Its metadata extension holds a name, symbol, URI and additional key-value pairs. A self-pointing metadata pointer lets the mint identify its own metadata (Solana Foundation, n.d.-d). Test the intended wallets and galleries before settling on this standard. Metaplex Core is a separate alternative if their support is better. Its published JSON examples include a GLB at `animation_url` (Metaplex, 2026). Wallet display of 3D files is a client capability.

### Accounts

| Account | Proposed owner and constraints |
| --- | --- |
| Mint | Token-2022. Zero decimals, one unit issued, mint authority removed, no freeze authority, permanent self-pointer. Permit only the intended extensions. |
| Recipient token account | Associated token account derived for the recipient, mint and Token-2022 program. The collector can transfer the work. Ownership grants no editing rights. |
| Crystal | Program-derived address (PDA) with seeds `[b"crystal", mint.key()]`. The Snowflakes program alone signs as this address. Use it as the metadata update authority until publication (Solana Foundation, n.d.-e). |
| Recorder | One public key fixed at seed. Signs observations and publication. A lost key stalls this version. Any key rotation policy needs approval before a live edition. |
| Payer | Signs and funds account deposits and transaction fees. Quote the rent-exempt minimum from the target cluster for the final serialized sizes (Solana Foundation, n.d.-f). |

Suggested fixed Borsh layout. Integers are unsigned and little-endian. Reserve all four entries at initialization. Validate the canonical bump and bind every instruction to the same mint. Use the fixed discriminator for the account type.

```text
CrystalV1
  discriminator [u8;8]
  version u8, bump u8, phase u8, count u8
  mint Pubkey, recorder Pubkey
  start_utc i64, weather_manifest_hash [u8;32]
  model_hash [u8;32]
  history [Observation;4]
  metadata_hash [u8;32]

Observation
  commit_slot u64
  temperature_centi_c i32, relative_humidity_centi_pct u32
  humidity_milli u16, gamma_milli u16
  source_hash [u8;32]
```

Total 388 bytes including the discriminator. Index and bounds derive from the array position. Version 1 fixes the seed geometry, boundary, mapping and step count. The model digest identifies a published manifest of source file hashes. Keep it retrievable. Size the separate mint for metadata growth. Measure serialized transactions against Solana’s 1,232-byte packet limit, including signatures (Solana Foundation, n.d.-h).

### Instructions

1. **seed** takes a fresh mint signer, payer, recipient and approved edition configuration. Require a curated issuer signature for the artist’s edition. Derive and initialize Crystal once, commit the weather manifest, read the current timestamp, check end-time arithmetic, and set the seed URI. Issue one unit and permanently remove mint authority. Use atomic instructions or a guarded initialization phase with no unprotected minting authority between transactions.
2. **record** takes the recorder signer, Crystal, index, weather averages and source digest. Require growing phase, the next unused index and an elapsed window from the runtime Clock. Verify measurement units and ranges. Compute both integers with widened, checked arithmetic. Append the actual commit slot. On entry four, transition to sealed. A late submission still refers to its original window. Several overdue observations can be recorded in order. A gap blocks later entries.
3. **publish** takes the recorder signer, Crystal, writable mint, Token-2022 program, URI and 32-byte digest. Require four entries, sealed phase and the expected metadata authorities. Validate the final URI under the edition’s storage policy. Sign as Crystal to update the URI and digest and remove update authority in one transaction. Mark published. Reject repeat publication, further writes, resets and account closure. This seal concerns the artwork. It never freezes the collector’s token account.

Enforce ownership, signer, writable and program-ID checks at every entry point. The draft assumes a trusted curator and recorder. Before claiming immutability, disclose who can upgrade the program or revoke upgrade authority after review. Decide how burned tokens and missed publication deadlines should appear in the archive.

### What Study 01 actually tested

The historical JavaScript rehearsal uses four invented 100-slot windows. It had no access to the minter’s location. Its counts were fixtures, never queried via Solana’s block API (Solana Foundation, n.d.-b). Keep this test separate from the first edition’s weather adapter.

For this **synthetic** study let N be the transaction count, F the number of failures and S the number of slots. Use integer division rounded down. These coefficients were chosen to keep the rehearsal near a plate. The first edition retires this mapping.

```text
u_milli = 350 + min(100, floor(N / S))
Γ_milli = 250 + (N == 0 ? 0 : floor(100 × F / N))
```

| Window | N | F | u | Γ |
| --- | ---: | ---: | ---: | ---: |
| 1000–1099 | 2,000 | 0 | 0.370 | 0.250 |
| 1100–1199 | 9,000 | 900 | 0.440 | 0.260 |
| 1200–1299 | 3,500 | 175 | 0.385 | 0.255 |
| 1300–1399 | 6,000 | 0 | 0.410 | 0.250 |

Divide each integer by 1,000 for the viewer. Hold each pair for 25% of 8,000 steps. The 100% key repeats the last pair. The fixture hashes compact JSON with ordered keys index, transactions and failures. The first edition will use the weather manifest and readings described above instead.

## From studio to token

In **WebGPU-Simulation**, choose **Speichern & Export → NFT-Vorschau als ZIP**. The exporter captures the displayed mesh, camera and frame. The archive contains a PNG, GLB, editable timeline, draft metadata, a file digest manifest and publishing notes. A saved browser recipe alone is private to that browser.

[Study 01 metadata](../prototype/edition/metadata.json) adds the growth record and individual SHA-256 digests. The rehearsal stores the final JSON digest in the local mint. For production, publish the PNG, GLB and record first, replace relative paths with durable addresses, then hash and publish the exact final JSON bytes. Fetch each file independently and compare digests before locking. Keep redundant copies. A locked URI pointing at a mutable web server cannot preserve the bytes on its own.

## How to rehearse

Run from the repository root using Node 22. The included sample can be inspected without dependencies. The [local lab](../tools/mint-lab/README.md) describes the packages and limitations.

```sh
node --test contract/score.test.mjs
npm ci --prefix tools/mint-lab
npm test --prefix tools/mint-lab
node tools/mint-lab/study.mjs
python3 -m http.server 8734 --bind 127.0.0.1
```

Open [the viewer study](http://127.0.0.1:8734/prototype/edition/). Running study.mjs rewrites the sample metadata and receipt with new disposable addresses. It uses the supplied images, model and score. It checks the transitions, then executes three local transactions in LiteSVM (Solana Foundation, n.d.-c). No RPC credentials or wallet are required.

For the next milestone, adapt the [rehearsal rules](../contract/score.mjs) to timestamped weather windows and then port them to a Solana program. Load its compiled binary into LiteSVM, advance its clock and check wrong signers, wrong mints, early or duplicate reports, late recovery, transfer, authority removal and failed publication rollback. Test real client rendering on a local validator or Devnet before any public mint. RPC `simulateTransaction` can preview one transaction without broadcasting it. It cannot carry a new account across separate simulations (Solana Foundation, n.d.-g).

## References

Metaplex. (2026, January 31). *JSON schema*. https://www.metaplex.com/docs/smart-contracts/core/json-schema

Solana Foundation. (n.d.-a). *Account types*. https://solana.com/developers/docs/core/accounts/account-types

Solana Foundation. (n.d.-b). *getBlock*. https://solana.com/developers/docs/rpc/http/getblock

Solana Foundation. (n.d.-c). *LiteSVM*. https://solana.com/developers/docs/tools/litesvm

Solana Foundation. (n.d.-d). *Metadata pointer & token metadata*. https://solana.com/developers/docs/tokens/extensions/metadata

Solana Foundation. (n.d.-e). *Program-derived addresses (PDAs)*. https://solana.com/developers/docs/core/pda

Solana Foundation. (n.d.-f). *Rent (storage deposit)*. https://solana.com/developers/docs/core/rent

Solana Foundation. (n.d.-g). *simulateTransaction*. https://solana.com/developers/docs/rpc/http/simulatetransaction

Solana Foundation. (n.d.-h). *Transaction structure*. https://solana.com/developers/docs/core/transactions/transaction-structure
