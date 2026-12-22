# Local mint rehearsal

This tool executes two signed transactions in an in-process LiteSVM. It creates a Token-2022 mint with a metadata pointer and on-mint token metadata, creates the recipient's associated token account, mints one indivisible token and removes the mint authority. It then reads the accounts back and checks supply, decimals, owner, metadata pointer and URI.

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

The local tool is a development aid. The installed dependency tree reported advisories during `npm audit` on 2026-12-19, including high severity transitive advisories. Review and resolve them before deployment or handling real funds. No automatic dependency downgrades were applied.

## Sources

- [Solana Developer Docs, Metadata Pointer & Token Metadata](https://solana.com/developers/docs/tokens/extensions/metadata)
- [LiteSVM Node implementation and examples](https://github.com/LiteSVM/litesvm/tree/master/crates/node-litesvm)

## Seed-to-portrait study

Run `node tools/mint-lab/study.mjs` from the repository root for the three-transaction version. It reads the supplied score and art, checks the four transitions, then mints with the seed URI. Its third transaction replaces that URI, stores the final JSON digest and removes metadata update authority. The result is verified from mint data. The local payer performs the updates in place of the proposed program. The study overwrites the local seed, metadata and receipt JSON. See [the program design](../../docs/solana-program.md).

The study command needs the system `unzip` utility. It checks hashes for all four ZIP entries against the manifest, compares the timeline and final portrait with the study, and extracts the matching model. The URI is only usable while the sample is served on localhost port 8734. The regular two-transaction command does not lock metadata.

### Recreate the visual study

The captured example uses the shared solver from main at ef2321d. Use that solver with the new export controls. Node must be able to resolve Playwright, with Chrome and WebGPU available. From the repository root, start another local server with `python3 -m http.server 8782 --bind 127.0.0.1`. Run the following in a second terminal in a scratch copy to preserve the original study.

```sh
node contract/rehearse.mjs > prototype/edition/score.json
node contract/capture.cjs
node tools/mint-lab/study.mjs
```

The capture writes the five PNGs and studio ZIP. The concept figure is a separate editorial snapshot. Check for boundary contact and compare the results visually before using another solver or changing the mapping. The receipt covers the JSON bytes, and those bytes include the hashes of the final portrait, model and score. This checks file integrity only.
