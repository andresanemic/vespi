# Verifier results

The suite uses generated accounts and simulated Horizon responses. The mainnet success fixture substitutes only the pinned sponsor public key in memory.

| Case | Output |
| --- | --- |
| Valid testnet chain | VERIFIED |
| Valid mainnet chain | VERIFIED |
| Valid multi-contribution chain | VERIFIED |
| Valid batch | VERIFIED |
| Offline testnet chain | CHECKED OFFLINE |
| Changed receipt | REJECTED receipt-digest-mismatch |
| Changed memo | REJECTED memo-mismatch |
| Reordered steps | REJECTED first-not-request |
| Cut step | REJECTED incomplete-chain |
| Invented step | REJECTED broken-prev |
| Wrong account | REJECTED actor-source-mismatch |
| Duplicate step | REJECTED duplicate-receipt |
| Repeated transaction across chains | REJECTED duplicate-transaction |
| Wrong role | REJECTED wrong-role |
| Fee above the cap | REJECTED fee-over-limit |
| Forbidden payment | REJECTED operation-not-allowed |
| Expired sponsor | REJECTED sponsor-expired |
| Unauthorized transaction sponsor | REJECTED sponsor-mismatch |
| Failed transaction | REJECTED transaction-failed |
| Wrong network | REJECTED wrong-network |
| Testnet rehearsal relabeled as mainnet | REJECTED rehearsal-on-mainnet |
| Noncanonical receipt JSON | REJECTED noncanonical-json |
| Horizon unavailable | UNAVAILABLE |
| Actor signature | REJECTED actor-signature-invalid |
| Sponsor signature | REJECTED sponsor-signature-invalid |
| Sponsor acts | REJECTED sponsor-is-actor |
| Foreign operation source | REJECTED operation-source-mismatch |
| Multiple operations | REJECTED operation-not-allowed |
| Wrong signing passphrase | REJECTED envelope-hash-mismatch |
| Sponsor not yet valid | REJECTED sponsor-not-yet-valid |
| Pinned mainnet sponsor | REJECTED unauthorized-sponsor |
| Mainnet policy widened | REJECTED mainnet-policy-limit |
| Mainnet policy expiry extended | REJECTED mainnet-policy-limit |
| Mainnet policy backdated | REJECTED mainnet-policy-limit |
| Testnet package filed as mainnet | REJECTED package-network-mismatch |
| Policy for another network | REJECTED policy-network-mismatch |
| Invalid sponsor window | REJECTED invalid-policy |
| Invalid close time | REJECTED invalid-close-time |
| Decreasing ledger | REJECTED anchor-order-mismatch |
| Missing Horizon transaction | REJECTED transaction-not-found |
| Horizon ledger mismatch | REJECTED horizon-mismatch |
| Horizon time mismatch | REJECTED horizon-mismatch |
| Malformed Horizon reply | UNAVAILABLE |
| Wrong chain ID | REJECTED wrong-chain |
| Wrong accepting actor | REJECTED accept-by-non-requester |
| Unknown accepted contribution | REJECTED accept-subject-not-in-chain |
| Wrong chain root | REJECTED wrong-chain-root |
| Index role mismatch | REJECTED wrong-role |
| Receipt metadata mismatch | REJECTED receipt-index-mismatch |
| Anchor metadata mismatch | REJECTED manifest-mismatch |
| Unexpected manifest field | REJECTED invalid-manifest-entry |
| Invalid anchor metadata | REJECTED invalid-transaction-entry |
| Incomplete transaction list | REJECTED transaction-count-mismatch |
| Unsafe root digest | REJECTED invalid-index |
| Unknown network | REJECTED wrong-network |
| Invalid XDR | REJECTED invalid-fee-bump |
| Unexpected package file | REJECTED unexpected-package-file |
| Too many files | REJECTED too-many-entries |
| Missing policy | REJECTED missing-policy |
| Oversize file | REJECTED file-too-large |
| Non-file manifest | REJECTED unsafe-file |
| File swapped after inspection | REJECTED file-changed |
| Directory symlink | REJECTED unsafe-directory |
| Unexpected receipt file | REJECTED unexpected-receipt-file |
| Missing receipt file | REJECTED missing-receipt-file |
| Invalid JSON | REJECTED invalid-json |
| Escaped duplicate JSON key | REJECTED duplicate-json-key |
| Repeated receipt across chains | REJECTED duplicate-receipt |
| Batch directory misnamed | REJECTED package-root-mismatch |
| Empty batch | REJECTED invalid-batch |
| Missing command path | REJECTED usage |

## Removed guards

| Guard | Test that detects removal |
| --- | --- |
| unsafe-directory | Directory symlink |
| too-many-entries | Too many files |
| unsafe-file | Non-file manifest |
| file-changed | File swapped after inspection |
| file-too-large | Oversize file |
| duplicate-json-key | Escaped duplicate JSON key |
| invalid-policy | Invalid sponsor window |
| policy-network-mismatch | Policy for another network |
| unauthorized-sponsor | Pinned mainnet sponsor |
| mainnet-policy-limit | Mainnet policy widened |
| unexpected-package-file | Unexpected package file |
| missing-policy | Missing policy |
| invalid-index | Unsafe root digest |
| wrong-network | Unknown network |
| package-network-mismatch | Testnet package filed as mainnet |
| package-root-mismatch | Batch directory misnamed |
| transaction-count-mismatch | Incomplete transaction list |
| invalid-manifest-entry | Unexpected manifest field |
| wrong-network | Wrong network |
| manifest-mismatch | Anchor metadata mismatch |
| duplicate-receipt | Duplicate step |
| duplicate-transaction | Repeated transaction across chains |
| unexpected-receipt-file | Unexpected receipt file |
| missing-receipt-file | Missing receipt file |
| rehearsal-on-mainnet | Testnet rehearsal relabeled as mainnet |
| envelope-hash-mismatch | Wrong signing passphrase |
| memo-mismatch | Changed memo |
| actor-source-mismatch | Wrong account |
| actor-signature-invalid | Actor signature |
| sponsor-mismatch | Unauthorized transaction sponsor |
| sponsor-is-actor | Sponsor acts |
| sponsor-signature-invalid | Sponsor signature |
| operation-not-allowed | Forbidden payment |
| operation-source-mismatch | Foreign operation source |
| fee-over-limit | Fee above the cap |
| invalid-close-time | Invalid close time |
| sponsor-not-yet-valid | Sponsor not yet valid |
| sponsor-expired | Expired sponsor |
| receipt-digest-mismatch | Changed receipt |
| wrong-role | Index role mismatch |
| receipt-index-mismatch | Receipt metadata mismatch |
| chain-rules | Reordered steps |
| wrong-chain-root | Wrong chain root |
| incomplete-chain | Cut step |
| anchor-order-mismatch | Decreasing ledger |
| transaction-not-found | Missing Horizon transaction |
| transaction-failed | Failed transaction |
| horizon-mismatch | Horizon ledger mismatch |
| usage | Missing command path |
| invalid-batch | Empty batch |
