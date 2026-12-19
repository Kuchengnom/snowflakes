import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { LiteSVM, FailedTransactionMetadata } from 'litesvm';
import { getTransactionDecoder } from '@solana/kit';
import { Keypair, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import {
  TOKEN_2022_PROGRAM_ID as programId, ExtensionType, getMintLen, TYPE_SIZE, LENGTH_SIZE,
  createInitializeMetadataPointerInstruction, createInitializeMint2Instruction,
  getAssociatedTokenAddressSync, createAssociatedTokenAccountInstruction,
  createMintToInstruction, createSetAuthorityInstruction, AuthorityType,
  unpackMint, unpackAccount, getMetadataPointerState,
} from '@solana/spl-token';
import { pack, unpack, createInitializeInstruction, Field, createUpdateFieldInstruction, createUpdateAuthorityInstruction } from '@solana/spl-token-metadata';

export function rehearse({ finish, name = 'Snowflakes — Time as Material', symbol = 'SNOW', uri = 'https://example.invalid/snowflakes/metadata.json' } = {}) {
  for (const [label, value, max] of [['name',name,32], ['symbol',symbol,10], ['uri',uri,200]]) {
    if (typeof value !== 'string' || !value || Buffer.byteLength(value) > max) throw new Error('Invalid ' + label);
  }
  if (finish && (!/^[a-f0-9]{64}$/.test(finish.hash) || !finish.uri || Buffer.byteLength(finish.uri)>200))
    throw new Error('Invalid final metadata');
  const svm = new LiteSVM();
  const payer = Keypair.generate();
  const owner = Keypair.generate().publicKey;
  const mint = Keypair.generate();
  const payerAddress = payer.publicKey.toBase58();
  const drop = svm.airdrop(payerAddress, 2_000_000_000n);
  if (!drop || drop instanceof FailedTransactionMetadata) throw new Error('Local airdrop failed');
  const signatures = [];
  function send(instructions, signers = []) {
    const tx = new Transaction({ feePayer: payer.publicKey, recentBlockhash: svm.latestBlockhash() }).add(...instructions);
    tx.sign(payer, ...signers);
    const result = svm.sendTransaction(getTransactionDecoder().decode(tx.serialize()));
    if (result instanceof FailedTransactionMetadata) throw new Error(result.toString() + '\n' + result.meta().prettyLogs());
    signatures.push(Buffer.from(result.signature()).toString('hex'));
  }
  const metadata = { updateAuthority: payer.publicKey, mint: mint.publicKey, name, symbol, uri, additionalMetadata: [] };
  const mintSpace = getMintLen([ExtensionType.MetadataPointer]);
  const fullSpace = mintSpace + TYPE_SIZE + LENGTH_SIZE + Math.max(pack(metadata).length, finish ? pack({
    ...metadata, uri:finish.uri, additionalMetadata:[['sha256',finish.hash]]
  }).length : 0);
  const lamports = Number(svm.minimumBalanceForRentExemption(BigInt(fullSpace)));
  send([
    SystemProgram.createAccount({fromPubkey:payer.publicKey, newAccountPubkey:mint.publicKey, lamports, space:mintSpace, programId}),
    createInitializeMetadataPointerInstruction(mint.publicKey, null, mint.publicKey, programId),
    createInitializeMint2Instruction(mint.publicKey, 0, payer.publicKey, null, programId),
    createInitializeInstruction({programId, metadata:mint.publicKey, updateAuthority:payer.publicKey,
      mint:mint.publicKey, mintAuthority:payer.publicKey, name, symbol, uri}),
  ], [mint]);
  const ata = getAssociatedTokenAddressSync(mint.publicKey, owner, false, programId);
  send([
    createAssociatedTokenAccountInstruction(payer.publicKey, ata, owner, mint.publicKey, programId),
    createMintToInstruction(mint.publicKey, ata, payer.publicKey, 1, [], programId),
    createSetAuthorityInstruction(mint.publicKey, payer.publicKey, AuthorityType.MintTokens, null, [], programId),
  ]);
  function info(key) {
    const account = svm.getAccount(key.toBase58());
    if (!account.exists) throw new Error('Missing local account');
    return {...account, owner: new PublicKey(account.programAddress), data:Buffer.from(account.data)};
  }
  if (finish) {
    const update = (field,value) => createUpdateFieldInstruction({
      programId, metadata:mint.publicKey, updateAuthority:payer.publicKey, field, value
    });
    send([update(Field.Uri,finish.uri), update('sha256',finish.hash),
      createUpdateAuthorityInstruction({programId,metadata:mint.publicKey,
        oldAuthority:payer.publicKey,newAuthority:null})]);
  }
  const mintAccount = unpackMint(mint.publicKey, info(mint.publicKey), programId);
  const tokenAccount = unpackAccount(ata, info(ata), programId);
  const pointer = getMetadataPointerState(mintAccount);
  // Decode the variable length metadata extension directly from the mint TLV.
  const tlv = mintAccount.tlvData;
  let stored;
  for (let offset=0; offset+4<=tlv.length;) {
    const type=tlv.readUInt16LE(offset), size=tlv.readUInt16LE(offset+2);
    if (type === ExtensionType.TokenMetadata) {
      stored=unpack(tlv.subarray(offset+4,offset+4+size));
      break;
    }
    offset+=4+size;
  }
  if (mintAccount.supply !== 1n || mintAccount.decimals !== 0 || mintAccount.mintAuthority !== null
    || tokenAccount.amount !== 1n || !tokenAccount.owner.equals(owner)
    || !pointer?.metadataAddress?.equals(mint.publicKey) || stored?.uri !== (finish?.uri ?? uri)
    || stored.name !== name || stored.symbol !== symbol || !stored.mint.equals(mint.publicKey)
    || (finish && (stored.updateAuthority || !stored.additionalMetadata.some(([key,value]) =>
      key === 'sha256' && value === finish.hash)))) throw new Error('Post-mint verification failed');
  return { environment:'LiteSVM local only', standard:'Token-2022', mint:mint.publicKey.toBase58(),
    owner:owner.toBase58(), tokenAccount:ata.toBase58(), supply:'1', decimals:0,
    mintAuthority:null, metadata:{name:stored.name,symbol:stored.symbol,uri:stored.uri},
    ...(finish && {seedUri:uri,metadataLocked:true,sha256:finish.hash}),
    transactions:signatures.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { values } = parseArgs({options:{metadata:{type:'string'}, uri:{type:'string'}}});
  const data = values.metadata ? JSON.parse(await readFile(values.metadata,'utf8')) : {};
  console.log(JSON.stringify(rehearse({name:data.name, symbol:data.symbol, uri:values.uri}), null, 2));
}
