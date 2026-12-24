# Vespi Connect agreement evidence (testnet)

Two accounts signed these terms before the work starts. The agreement is not completed: there is no ACCEPT, and this is not a contribution.
The steps come from a local test index, not from the index of published agreements. Which agreement is live for a need is stated by the app, not by this package.

1. Follow `index.json` from the REQUEST to the AGREE. Both carry the digest of the file in `terms/`.
2. Compute the SHA-256 of each file in `receipts/` as stored. It must match the file's digest and the transaction's `MEMO_HASH`.
3. Run the verifier of the Vespi repository on this directory. Its README says what a verdict proves.
