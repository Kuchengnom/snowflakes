// Executable specification. Slot, signer and digest arguments are fixtures.
// The Solana program must obtain the first two from the runtime.
const requireRule = (ok, message) => { if (!ok) throw Error(message); };
const uint = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export function seed({mint, recorder, slot, span, modelHash}) {
  requireRule([mint, recorder].every(x => typeof x === 'string' && x.length > 0), 'identity');
  requireRule(uint(slot) && uint(span, 0xffffffff) && span > 0 && uint(slot + 4*span), 'clock');
  requireRule(digest(modelHash), 'model');
  return {mint, recorder, slot, span, modelHash, version:1, phase:'growing', history:[]};
}

export function record(state, {signer, now, index, transactions, failures, sourceHash}) {
  requireRule(state.phase === 'growing' && signer === state.recorder, 'permission');
  requireRule(index === state.history.length && index < 4, 'sequence');
  const start = state.slot + index * state.span;
  const end = start + state.span;
  requireRule(uint(now) && now >= end && now >= (state.history.at(-1)?.now ?? 0), 'clock');
  requireRule(uint(transactions, 0xffffffff) && uint(failures, transactions) && digest(sourceHash), 'source');
  const humidity = 350 + Math.min(100, Math.floor(transactions / state.span));
  const gamma = 250 + (transactions ? Math.floor(100 * failures / transactions) : 0);
  const entry = {index, start, end, now, transactions, failures, sourceHash, humidity, gamma};
  return {...state, phase:index === 3 ? 'sealed' : 'growing', history:[...state.history, entry]};
}

export function publish(state, {signer, uri, metadataHash}) {
  requireRule(state.phase === 'sealed' && signer === state.recorder, 'permission');
  requireRule(digest(metadataHash) && typeof uri === 'string' && /^(ipfs|https|http(?=:\/\/127\.0\.0\.1:8734\/)):\/\/[!-~]+$/.test(uri)
    && uri.length <= 200, 'metadata');
  return {...state, phase:'published', uri, metadataHash};
}

export function recipe(state) {
  requireRule(state.history.length === 4, 'incomplete');
  const track = field => [...state.history,state.history[3]].map((entry,i) =>
    ({time:i*25,value:entry[field]/1000,interpolation:'hold'}));
  return {presetId:'9',mode:'gpu',time:100,boundary:'reservoir',
    tracks:{gamma:track('gamma'),u:track('humidity')}};
}
