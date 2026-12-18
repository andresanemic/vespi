# Verifier results

The suite uses generated accounts and simulated Horizon responses. The mainnet success fixture substitutes only the pinned sponsor public key in memory.

CLI tests exercise the process exit code and output through a directory link. The native file-symlink test requires permission to create symlinks. File guards use simulated link metadata on Windows when native symlinks are unavailable.

| Case | Output |
| --- | --- |
| Valid testnet chain | VERIFIED |
| Valid mainnet chain | VERIFIED |
| Mainnet without package policy | VERIFIED |
| Valid multi-contribution chain | VERIFIED |
| Valid batch | VERIFIED |
| Wallet delivery permission | VERIFIED |
| Wallet delivery permission in base64 | VERIFIED |
| Wallet delivery permission on mainnet | VERIFIED |
| Uppercase digest folder | VERIFIED |
| Uppercase digest batch folders | VERIFIED |
| Matching expected network and root | VERIFIED |
| Package root junction | VERIFIED |
| Batch root junction | VERIFIED |
| Sponsor valid at exact start | VERIFIED |
| Sponsor valid one millisecond before expiry | VERIFIED |
| Receipt dates out of order | VERIFIED |
| Explicit actor as operation source | VERIFIED |
| Offline testnet chain | CHECKED OFFLINE |
| Historical window verifies the retired sponsor | VERIFIED |
| Current window verifies the rotated sponsor | VERIFIED |
| Retired sponsor valid one millisecond before its window ends | VERIFIED |
| Rotated sponsor valid at the start of its window | VERIFIED |
| Chain across the sponsor rotation | VERIFIED |
| Package narrows the historical window | VERIFIED |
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
| Device changed after inspection | REJECTED file-changed |
| Unexpected receipt file | REJECTED unexpected-receipt-file |
| Missing receipt file | REJECTED missing-receipt-file |
| Delivery permission signed by another account | REJECTED assignment-signature-invalid |
| Delivery permission for another network | REJECTED assignment-signature-invalid |
| Delivery permission for another chain | REJECTED assignment-signature-invalid |
| Delivery permission for another contributor | REJECTED assignment-signature-invalid |
| Delivery permission signed as raw bytes | REJECTED assignment-signature-invalid |
| Delivery permission on the request | REJECTED invalid-manifest-entry |
| Delivery permission on the acceptance | REJECTED invalid-manifest-entry |
| Empty delivery permission | REJECTED invalid-assignment |
| Null delivery permission | REJECTED invalid-assignment |
| Delivery permission without its scheme | REJECTED invalid-assignment |
| Receipt with a byte-order mark | REJECTED invalid-json |
| Index with a byte-order mark | REJECTED invalid-json |
| Receipt with invalid UTF-8 | REJECTED invalid-utf8 |
| Invalid JSON | REJECTED invalid-json |
| Escaped duplicate JSON key | REJECTED duplicate-json-key |
| Repeated receipt across chains | REJECTED duplicate-receipt |
| Batch directory misnamed | REJECTED package-root-mismatch |
| Empty batch | REJECTED invalid-batch |
| Missing command path | REJECTED usage |
| Multiple command paths | REJECTED usage |
| Empty command path | REJECTED usage |
| Unsupported expected network | REJECTED usage |
| Malformed expected root | REJECTED usage |
| Wrong expected network | REJECTED expected-network-mismatch |
| Wrong expected root | REJECTED expected-root-mismatch |
| Single directory misnamed | REJECTED package-root-mismatch |
| Digest alias misnamed | REJECTED package-root-mismatch |
| Wrong canonical digest behind alias | REJECTED package-root-mismatch |
| Contributor is requester | REJECTED contributor-is-requester |
| Batch second package missing index | REJECTED unsafe-file |
| Batch second package invalid locally | REJECTED noncanonical-json |
| Batch second package invalid on Horizon | REJECTED horizon-mismatch |
| Batch child junction | REJECTED unsafe-directory |
| Digest file in batch | REJECTED unsafe-directory |
| Unexpected folder in batch | REJECTED invalid-batch |
| Receipts junction | REJECTED unsafe-directory |
| Sponsor one millisecond before validFrom | REJECTED sponsor-not-yet-valid |
| Sponsor one millisecond after expiresAt | REJECTED sponsor-expired |
| Sponsor expires at final step | REJECTED sponsor-expired |
| Actor signature with correct hint, wrong bytes | REJECTED actor-signature-invalid |
| Sponsor signature with correct hint, wrong bytes | REJECTED sponsor-signature-invalid |
| Signature with incorrect hint | REJECTED actor-signature-invalid |
| Signature shorter than 64 bytes | REJECTED actor-signature-invalid |
| Policy sponsor is malformed | REJECTED invalid-policy |
| Policy maximum is zero | REJECTED invalid-policy |
| Policy maximum is fractional | REJECTED invalid-policy |
| Policy has an unexpected field | REJECTED invalid-policy |
| Policy starts and ends at the same instant | REJECTED invalid-policy |
| Index version mismatch | REJECTED invalid-index |
| Index root is not a string | REJECTED invalid-index |
| Index receipt list is not an array | REJECTED invalid-index |
| Index receipt list is too long | REJECTED invalid-index |
| Index has an unexpected field | REJECTED invalid-index |
| Transaction list is not an array | REJECTED transaction-count-mismatch |
| Unexpected transaction field | REJECTED invalid-manifest-entry |
| Index digest mismatch | REJECTED manifest-mismatch |
| Index txHash mismatch | REJECTED manifest-mismatch |
| Index ledger mismatch | REJECTED manifest-mismatch |
| Index explorer mismatch | REJECTED manifest-mismatch |
| Ledger beyond uint32 | REJECTED manifest-mismatch |
| Receipt index kind mismatch | REJECTED receipt-index-mismatch |
| Receipt index account mismatch | REJECTED receipt-index-mismatch |
| Transaction actor mismatch | REJECTED receipt-index-mismatch |
| Transaction manifest sponsor mismatch | REJECTED sponsor-mismatch |
| Decreasing close time | REJECTED anchor-order-mismatch |
| Historical window rejects the rotated sponsor | REJECTED sponsor-mismatch |
| Current window rejects the retired sponsor | REJECTED sponsor-mismatch |
| Current window rejects the historical fee ceiling | REJECTED fee-over-limit |
| Retired sponsor rejected at the exact end of its window | REJECTED sponsor-mismatch |
| Rotated sponsor rejected one millisecond before its window | REJECTED sponsor-mismatch |
| Transaction after the last window | REJECTED sponsor-expired |
| Transaction before the first window | REJECTED sponsor-not-yet-valid |
| Transaction between two windows | REJECTED sponsor-expired |
| Package borrows the historical fee ceiling in the current window | REJECTED mainnet-policy-limit |
| Package policy spans the sponsor rotation | REJECTED mainnet-policy-limit |
| Package names the retired sponsor for the current window | REJECTED mainnet-policy-limit |
| Package names a sponsor outside every window | REJECTED unauthorized-sponsor |
| Repository windows overlap | REJECTED invalid-policy |
| Repository window for another network | REJECTED invalid-policy |
| Repository window is malformed | REJECTED invalid-policy |
| Repository policy is not a list | REJECTED invalid-policy |
| Repository policy is empty | REJECTED invalid-policy |
| Actor signature at step 0 | REJECTED actor-signature-invalid |
| Sponsor signature at step 0 | REJECTED sponsor-signature-invalid |
| Memo value at step 0 | REJECTED memo-mismatch |
| Memo type at step 0 | REJECTED memo-mismatch |
| Actor source at step 0 | REJECTED actor-source-mismatch |
| Fee above cap at step 0 | REJECTED fee-over-limit |
| Zero fee at step 0 | REJECTED fee-over-limit |
| Forbidden payment at step 0 | REJECTED operation-not-allowed |
| Multiple operations at step 0 | REJECTED operation-not-allowed |
| Foreign operation source at step 0 | REJECTED operation-source-mismatch |
| Unauthorized sponsor at step 0 | REJECTED sponsor-mismatch |
| Horizon hash at step 0 | REJECTED horizon-mismatch |
| Horizon ledger at step 0 | REJECTED horizon-mismatch |
| Horizon envelope_xdr at step 0 | REJECTED horizon-mismatch |
| Horizon source_account at step 0 | REJECTED horizon-mismatch |
| Horizon fee_account at step 0 | REJECTED horizon-mismatch |
| Horizon created_at at step 0 | REJECTED horizon-mismatch |
| Horizon successful at step 0 | REJECTED transaction-failed |
| Horizon HTTP 404 at step 0 | REJECTED transaction-not-found |
| Horizon HTTP 503 at step 0 | UNAVAILABLE |
| Horizon redirect at step 0 | UNAVAILABLE |
| Actor signature at step 1 | REJECTED actor-signature-invalid |
| Sponsor signature at step 1 | REJECTED sponsor-signature-invalid |
| Memo value at step 1 | REJECTED memo-mismatch |
| Memo type at step 1 | REJECTED memo-mismatch |
| Actor source at step 1 | REJECTED actor-source-mismatch |
| Fee above cap at step 1 | REJECTED fee-over-limit |
| Zero fee at step 1 | REJECTED fee-over-limit |
| Forbidden payment at step 1 | REJECTED operation-not-allowed |
| Multiple operations at step 1 | REJECTED operation-not-allowed |
| Foreign operation source at step 1 | REJECTED operation-source-mismatch |
| Unauthorized sponsor at step 1 | REJECTED sponsor-mismatch |
| Horizon hash at step 1 | REJECTED horizon-mismatch |
| Horizon ledger at step 1 | REJECTED horizon-mismatch |
| Horizon envelope_xdr at step 1 | REJECTED horizon-mismatch |
| Horizon source_account at step 1 | REJECTED horizon-mismatch |
| Horizon fee_account at step 1 | REJECTED horizon-mismatch |
| Horizon created_at at step 1 | REJECTED horizon-mismatch |
| Horizon successful at step 1 | REJECTED transaction-failed |
| Horizon HTTP 404 at step 1 | REJECTED transaction-not-found |
| Horizon HTTP 503 at step 1 | UNAVAILABLE |
| Horizon redirect at step 1 | UNAVAILABLE |
| Actor signature at step 2 | REJECTED actor-signature-invalid |
| Sponsor signature at step 2 | REJECTED sponsor-signature-invalid |
| Memo value at step 2 | REJECTED memo-mismatch |
| Memo type at step 2 | REJECTED memo-mismatch |
| Actor source at step 2 | REJECTED actor-source-mismatch |
| Fee above cap at step 2 | REJECTED fee-over-limit |
| Zero fee at step 2 | REJECTED fee-over-limit |
| Forbidden payment at step 2 | REJECTED operation-not-allowed |
| Multiple operations at step 2 | REJECTED operation-not-allowed |
| Foreign operation source at step 2 | REJECTED operation-source-mismatch |
| Unauthorized sponsor at step 2 | REJECTED sponsor-mismatch |
| Horizon hash at step 2 | REJECTED horizon-mismatch |
| Horizon ledger at step 2 | REJECTED horizon-mismatch |
| Horizon envelope_xdr at step 2 | REJECTED horizon-mismatch |
| Horizon source_account at step 2 | REJECTED horizon-mismatch |
| Horizon fee_account at step 2 | REJECTED horizon-mismatch |
| Horizon created_at at step 2 | REJECTED horizon-mismatch |
| Horizon successful at step 2 | REJECTED transaction-failed |
| Horizon HTTP 404 at step 2 | REJECTED transaction-not-found |
| Horizon HTTP 503 at step 2 | UNAVAILABLE |
| Horizon redirect at step 2 | UNAVAILABLE |
| README.md symlink | REJECTED unsafe-file |
| index.json symlink | REJECTED unsafe-file |
| transactions.json symlink | REJECTED unsafe-file |
| policy.json symlink | REJECTED unsafe-file |
| individual receipt symlink | REJECTED unsafe-file |

## Removed guards (58/58 killed)

| Guard | Test that detects removal |
| --- | --- |
| unsafe-directory | Batch child junction |
| too-many-entries | Too many files |
| unsafe-file | Non-file manifest |
| file-changed | File swapped after inspection |
| file-too-large | Oversize file |
| duplicate-json-key | Escaped duplicate JSON key |
| invalid-policy | Repository windows overlap |
| missing-policy | Missing policy |
| invalid-policy | Invalid sponsor window |
| policy-network-mismatch | Policy for another network |
| unauthorized-sponsor | Pinned mainnet sponsor |
| mainnet-policy-limit | Mainnet policy widened |
| unexpected-package-file | Unexpected package file |
| invalid-index | Unsafe root digest |
| wrong-network | Unknown network |
| package-network-mismatch | Testnet package filed as mainnet |
| package-root-mismatch | Batch directory misnamed |
| expected-network-mismatch | Wrong expected network |
| expected-root-mismatch | Wrong expected root |
| transaction-count-mismatch | Incomplete transaction list |
| invalid-manifest-entry | Unexpected manifest field |
| wrong-network | Wrong network |
| manifest-mismatch | Anchor metadata mismatch |
| duplicate-receipt | Duplicate step |
| duplicate-transaction | Repeated transaction across chains |
| unexpected-receipt-file | Unexpected receipt file |
| missing-receipt-file | Missing receipt file |
| invalid-assignment | Empty delivery permission |
| assignment-signature-invalid | Delivery permission signed by another account |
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
| contributor-is-requester | Contributor is requester |
| wrong-chain-root | Wrong chain root |
| incomplete-chain | Cut step |
| anchor-order-mismatch | Decreasing ledger |
| transaction-not-found | Missing Horizon transaction |
| transaction-failed | Failed transaction |
| horizon-mismatch | Horizon ledger mismatch |
| usage | Missing command path |
| usage | Unsupported expected network |
| usage | Malformed expected root |
| invalid-batch | Empty batch |

## Condition and coverage mutants (106/111 killed)

| Mutation | Test or survivor explanation |
| --- | --- |
| directory type | Digest file in batch |
| directory link flag | Survived: lstat reports a link as a link, so isDirectory() already rejects it. |
| file type | Non-file manifest |
| file link flag | Survived: lstat reports a link as a link, so isFile() already rejects it. |
| opened file type | Survived: The original lstat requires a file and the open handle must retain its device and inode. |
| opened file device | Device changed after inspection |
| opened file inode | File swapped after inspection |
| delivery permission only on the contribution | Delivery permission on the request |
| delivery permission format | Delivery permission without its scheme |
| delivery permission network | Wallet delivery permission |
| delivery permission check | Delivery permission signed by another account |
| byte-order mark kept | Receipt with a byte-order mark |
| strict UTF-8 | Receipt with invalid UTF-8 |
| batch filters ordinary files | Valid batch |
| batch retains digest files | Digest file in batch |
| testnet requires policy | Missing policy |
| policy fields | Policy has an unexpected field |
| policy sponsor key | Policy sponsor is malformed |
| policy fee integer | Policy maximum is fractional |
| policy fee above zero | Policy maximum is zero |
| policy window order | Policy starts and ends at the same instant |
| pinned fee ceiling | Mainnet policy widened |
| pinned validity start | Mainnet policy backdated |
| pinned validity end | Mainnet policy expiry extended |
| package narrows a window of its own sponsor | Package names the retired sponsor for the current window |
| repository policy has a window | Repository policy is empty |
| repository windows are well formed | Repository window is malformed |
| repository windows are mainnet | Repository window for another network |
| repository windows in order | Repository windows overlap |
| only the latest window | Historical window verifies the retired sponsor |
| only the first window | Current window verifies the rotated sponsor |
| window start is inclusive | Rotated sponsor valid at the start of its window |
| earlier window for a transaction before every window | Transaction before the first window |
| index fields | Index has an unexpected field |
| index version | Index version mismatch |
| index root type | Index root is not a string |
| index root format | Unsafe root digest |
| index receipt list type | Index receipt list is not an array |
| index receipt list maximum | Index receipt list is too long |
| directory network binding | Testnet package filed as mainnet |
| directory digest recognition | Valid testnet chain |
| directory digest binding | Single directory misnamed |
| given path digest binding | Digest alias misnamed |
| resolved path digest binding | Wrong canonical digest behind alias |
| directory digest case | Uppercase digest folder |
| expected network binding | Wrong expected network |
| expected root binding | Wrong expected root |
| transaction list type | Transaction list is not an array |
| transaction list length | Incomplete transaction list |
| step manifest fields | Unexpected manifest field |
| transaction manifest fields | Unexpected transaction field |
| manifest digest | Index digest mismatch |
| manifest transaction hash | Index txHash mismatch |
| manifest ledger | Index ledger mismatch |
| manifest envelope hash | Anchor metadata mismatch |
| manifest ledger maximum | Ledger beyond uint32 |
| manifest explorer URL | Index explorer mismatch |
| signature hint | Signature with incorrect hint |
| signature size | Survived: The SDK Ed25519 verifier also rejects signatures of the wrong length. |
| signature cryptographic verification | Actor signature with correct hint, wrong bytes |
| memo type | Memo type at step 0 |
| memo digest | Memo value at step 0 |
| actor key format | Survived: The receipt account must equal the Stellar account rendered from the XDR source. |
| actor transaction source | Actor source at step 0 |
| pinned sponsor equality | Unauthorized sponsor at step 0 |
| manifest sponsor equality | Transaction manifest sponsor mismatch |
| operation count | Multiple operations at step 0 |
| operation type | Forbidden payment at step 0 |
| implicit operation source | Valid testnet chain |
| explicit operation source | Foreign operation source at step 0 |
| fee strictly positive | Zero fee at step 0 |
| fee at or below ceiling | Fee above cap at step 0 |
| fee ceiling is inclusive | Valid testnet chain |
| validity start is inclusive | Sponsor valid at exact start |
| validity start bound | Sponsor one millisecond before validFrom |
| expiry is exclusive | Sponsor expires at final step |
| expiry bound | Sponsor one millisecond after expiresAt |
| receipt kind binding | Receipt index kind mismatch |
| receipt prev binding | Receipt metadata mismatch |
| receipt index actor binding | Receipt index account mismatch |
| receipt transaction actor binding | Transaction actor mismatch |
| distinct contributor | Contributor is requester |
| apply distinct accounts only to contributions | Valid testnet chain |
| anchor order by ledger | Decreasing ledger |
| anchor order by close time | Decreasing close time |
| HTTP success status | Horizon HTTP 503 at step 0 |
| HTTP not found status | Horizon HTTP 404 at step 0 |
| Horizon redirect refusal | Horizon redirect at step 0 |
| Horizon successful is boolean | Malformed Horizon reply |
| Horizon transaction success | Horizon successful at step 0 |
| Horizon hash | Horizon hash at step 0 |
| Horizon envelope | Horizon envelope_xdr at step 0 |
| Horizon source account | Horizon source_account at step 0 |
| Horizon fee account | Horizon fee_account at step 0 |
| Horizon ledger | Horizon ledger at step 0 |
| Horizon close time | Horizon created_at at step 0 |
| missing CLI path | Multiple command paths |
| empty CLI path | Empty command path |
| expected network syntax | Unsupported expected network |
| expected root syntax | Malformed expected root |
| nonempty batch | Empty batch |
| batch package names | Unexpected folder in batch |
| read second package | Batch second package missing index |
| verify second package locally | Batch second package invalid locally |
| verify second package on Horizon | Batch second package invalid on Horizon |
| local checks at step 0 | Actor signature at step 0 |
| Horizon checks at step 0 | Horizon hash at step 0 |
| local checks at step 1 | Actor signature at step 1 |
| Horizon checks at step 1 | Horizon hash at step 1 |
| local checks at step 2 | Actor signature at step 2 |
| Horizon checks at step 2 | Horizon hash at step 2 |
