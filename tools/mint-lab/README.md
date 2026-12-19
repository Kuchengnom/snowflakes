# Local mint rehearsal

This tool runs two signed transactions in LiteSVM, inside the Node process. It creates a Token-2022 mint with a metadata pointer and on-mint token metadata, creates the recipient's associated token account, mints one indivisible token and removes the mint authority. It then reads the accounts back and checks supply, decimals, owner, metadata pointer and URI.

## Run

Use Node.js 22 on a platform supported by the LiteSVM native package.

```sh
cd tools/mint-lab
npm ci
npm test
npm run mint
npm run mint -- --metadata /path/to/metadata.json --uri https://example.org/metadata.json
```

The optional JSON supplies `name` and `symbol`. The URI argument is the address the mint will store for the published JSON. The default `example.invalid` address is a placeholder. Names, symbols and URIs are limited here to 32, 10 and 200 UTF-8 bytes respectively. Output is a JSON summary with the generated mint and recipient addresses. Every run creates fresh ephemeral keys. No wallet, RPC endpoint, SOL or public transaction is used.

## Scope

LiteSVM executes the standard programs locally. Its addresses and transactions do not exist on a public cluster. The tool does not upload the JSON or media, fetch the URI, deploy a custom growth program, or simulate a changing NFT. The URI can reference JSON describing a separately hosted GLB or image. Wallet and marketplace support for Token-2022 metadata varies. Test the intended clients before deciding on this standard for production. The metadata update authority remains the ephemeral payer, whose key is discarded. The mint authority is revoked.

The tool is meant for local development only. On 2026-12-19, `npm audit` reported advisories in the installed dependency tree, some of them high-severity advisories in transitive dependencies. Review and resolve them before deploying anything or handling real funds. Dependencies were not downgraded automatically.

## Sources

- [Solana Developer Docs, Metadata Pointer & Token Metadata](https://solana.com/developers/docs/tokens/extensions/metadata)
- [LiteSVM Node implementation and examples](https://github.com/LiteSVM/litesvm/tree/master/crates/node-litesvm)

## Seed-to-portrait study

Run `node tools/mint-lab/study.mjs` from the repository root for the three-transaction version. It reads the supplied score and art, checks the four transitions, then mints with the seed URI. Its third transaction replaces that URI, stores the final JSON digest and removes metadata update authority. The script then checks the result against the mint account data. Here the local payer makes the updates that the proposed program would make. The study overwrites the local seed, metadata and receipt JSON. See [the program design](../../docs/solana-program.md).

The study command needs the system `unzip` utility. It checks hashes for all four ZIP entries against the manifest, compares the timeline and final portrait with the study, and extracts the matching model. The URI is only usable while the sample is served on localhost port 8734. The regular two-transaction command does not lock metadata.

### Recreate the visual study

The captured example uses the shared solver from main at ef2321d. Use that solver with the new export controls. Node must be able to resolve Playwright, with Chrome and WebGPU available. From the repository root, start another local server with `python3 -m http.server 8782 --bind 127.0.0.1`. Run the following in a second terminal in a scratch copy to preserve the original study.

```sh
node contract/rehearse.mjs > prototype/edition/score.json
node contract/capture.cjs
node tools/mint-lab/study.mjs
```

The capture writes the five PNGs and studio ZIP. The concept figure is a separate editorial snapshot. Check for boundary contact and compare the results visually before using another solver or changing the mapping. The receipt covers the JSON bytes, and those bytes contain the hashes of the final portrait, model and score. This proves only that the files are intact, not that the growth is correct.
