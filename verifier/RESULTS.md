# Verifier results

The suite uses generated accounts and simulated Horizon responses. The mainnet success fixture substitutes only the pinned sponsor public key in memory. The pubnet packages named "Connect" are vectors signed by generated accounts: none is a signature on mainnet, and the ones that verify do it against a sponsor policy that exists only in the test.

CLI tests exercise the process exit code and output through a directory link. The native file-symlink test requires permission to create symlinks. File guards use simulated link metadata on Windows when native symlinks are unavailable.

Cases named "Connect" are version 2 packages, an agreement signed before the work, with simulated Horizon and Stellar RPC responses. "(agreement)" is the partial package and "(completed)" the whole chain with the same REQUEST and AGREE. The offline cases are also published as files in [`vectors/connect/`](vectors/connect), except the ones that need a file system or a flag.

An `agreement` result shows that two accounts signed the same terms. It does not show that the work was done, and it is not a contribution. No result says whether an agreement is the live one for its need. Every Connect case here uses generated accounts: no Connect receipt is signed on mainnet yet, and the testnet check of time bounds on a fee-bump anchor is still to be done.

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
| Horizon answer without end at step 0 | UNAVAILABLE |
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
| Horizon answer without end at step 1 | UNAVAILABLE |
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
| Horizon answer without end at step 2 | UNAVAILABLE |
| Horizon redirect at step 2 | UNAVAILABLE |
| README.md symlink | REJECTED unsafe-file |
| index.json symlink | REJECTED unsafe-file |
| transactions.json symlink | REJECTED unsafe-file |
| policy.json symlink | REJECTED unsafe-file |
| individual receipt symlink | REJECTED unsafe-file |
| Batch outage before a failed package | UNAVAILABLE |
| Unsupported version 3 index | REJECTED unsupported-version |
| Version 1 and version 2 packages in one batch | VERIFIED |
| Version 1 and version 2 packages with Horizon down | UNAVAILABLE |
| Connect valid (agreement) | CHECKED OFFLINE |
| Connect valid (completed) | CHECKED OFFLINE |
| Connect AGREE closes 604799 seconds after the REQUEST (agreement) | CHECKED OFFLINE |
| Connect AGREE closes 604799 seconds after the REQUEST (completed) | CHECKED OFFLINE |
| Connect AGREE closes 604800 seconds after the REQUEST (agreement) | CHECKED OFFLINE |
| Connect AGREE closes 604800 seconds after the REQUEST (completed) | CHECKED OFFLINE |
| Connect AGREE closes 604801 seconds after the REQUEST (agreement) | REJECTED agree-after-expiry |
| Connect AGREE closes 604801 seconds after the REQUEST (completed) | REJECTED agree-after-expiry |
| Connect AGREE closes 604801 seconds after the REQUEST with a later bound (agreement) | REJECTED agree-after-expiry |
| Connect AGREE closes 604801 seconds after the REQUEST with a later bound (completed) | REJECTED agree-after-expiry |
| Connect AGREE closes before the REQUEST (agreement) | REJECTED anchor-order-mismatch |
| Connect AGREE closes before the REQUEST (completed) | REJECTED anchor-order-mismatch |
| Connect AGREE in an earlier ledger (agreement) | REJECTED anchor-order-mismatch |
| Connect AGREE in an earlier ledger (completed) | REJECTED anchor-order-mismatch |
| Connect AGREE in the same ledger, applied after (agreement) | CHECKED OFFLINE |
| Connect AGREE in the same ledger, applied after (completed) | CHECKED OFFLINE |
| Connect AGREE in the same ledger, applied before (agreement) | REJECTED anchor-order-mismatch |
| Connect AGREE in the same ledger, applied before (completed) | REJECTED anchor-order-mismatch |
| Connect AGREE in the same ledger with the same application order (agreement) | REJECTED anchor-order-mismatch |
| Connect AGREE in the same ledger with the same application order (completed) | REJECTED anchor-order-mismatch |
| Connect Same ledger with two close times (agreement) | REJECTED close-time-mismatch |
| Connect Same ledger with two close times (completed) | REJECTED close-time-mismatch |
| Connect AGREE in the next ledger, in the same second (agreement) | CHECKED OFFLINE |
| Connect AGREE in the next ledger, in the same second (completed) | CHECKED OFFLINE |
| Connect AGREE in an earlier ledger, in the same second (agreement) | REJECTED anchor-order-mismatch |
| Connect AGREE in an earlier ledger, in the same second (completed) | REJECTED anchor-order-mismatch |
| Connect AGREE in the next ledger, in the same second with a smaller fraction (agreement) | CHECKED OFFLINE |
| Connect AGREE in the next ledger, in the same second with a smaller fraction (completed) | CHECKED OFFLINE |
| Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (agreement) | CHECKED OFFLINE |
| Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (completed) | CHECKED OFFLINE |
| Connect First transaction of its ledger (agreement) | CHECKED OFFLINE |
| Connect First transaction of its ledger (completed) | CHECKED OFFLINE |
| Connect AGREE without a close time (agreement) | REJECTED invalid-manifest-entry |
| Connect AGREE without a close time (completed) | REJECTED invalid-manifest-entry |
| Connect AGREE with a malformed close time (agreement) | REJECTED invalid-close-time |
| Connect AGREE with a malformed close time (completed) | REJECTED invalid-close-time |
| Connect REQUEST with a null close time (agreement) | REJECTED invalid-close-time |
| Connect REQUEST with a null close time (completed) | REJECTED invalid-close-time |
| Connect AGREE without time bounds (agreement) | REJECTED agree-unbounded |
| Connect AGREE without time bounds (completed) | REJECTED agree-unbounded |
| Connect AGREE with maxTime zero (agreement) | REJECTED agree-unbounded |
| Connect AGREE with maxTime zero (completed) | REJECTED agree-unbounded |
| Connect AGREE bound one second over the limit (agreement) | REJECTED agree-bound-over-limit |
| Connect AGREE bound one second over the limit (completed) | REJECTED agree-bound-over-limit |
| Connect AGREE declared after its own bound (agreement) | REJECTED close-after-bound |
| Connect AGREE declared after its own bound (completed) | REJECTED close-after-bound |
| Connect AGREE declared exactly at its bound (agreement) | CHECKED OFFLINE |
| Connect AGREE declared exactly at its bound (completed) | CHECKED OFFLINE |
| Connect REQUEST declared after its own bound (agreement) | REJECTED close-after-bound |
| Connect REQUEST declared after its own bound (completed) | REJECTED close-after-bound |
| Connect REQUEST without time bounds (agreement) | REJECTED anchor-unbounded |
| Connect REQUEST without time bounds (completed) | REJECTED anchor-unbounded |
| Connect CONTRIBUTE declared exactly at its bound (completed) | CHECKED OFFLINE |
| Connect CONTRIBUTE declared after its own bound (completed) | REJECTED close-after-bound |
| Connect ACCEPT with maxTime zero (completed) | REJECTED anchor-unbounded |
| Connect CONTRIBUTE in an earlier ledger (completed) | REJECTED anchor-order-mismatch |
| Connect CONTRIBUTE closes before the previous step (completed) | REJECTED anchor-order-mismatch |
| Connect CONTRIBUTE in the ledger of the previous step, applied after (completed) | CHECKED OFFLINE |
| Connect CONTRIBUTE in the ledger of the previous step, applied before (completed) | REJECTED anchor-order-mismatch |
| Connect CONTRIBUTE in the ledger of the previous step with the same application order (completed) | REJECTED anchor-order-mismatch |
| Connect CONTRIBUTE in the ledger of the previous step with another close time (completed) | REJECTED close-time-mismatch |
| Connect CONTRIBUTE without time bounds (completed) | REJECTED anchor-unbounded |
| Connect ACCEPT in an earlier ledger (completed) | REJECTED anchor-order-mismatch |
| Connect ACCEPT closes before the previous step (completed) | REJECTED anchor-order-mismatch |
| Connect ACCEPT in the ledger of the previous step, applied after (completed) | CHECKED OFFLINE |
| Connect ACCEPT in the ledger of the previous step, applied before (completed) | REJECTED anchor-order-mismatch |
| Connect ACCEPT in the ledger of the previous step with the same application order (completed) | REJECTED anchor-order-mismatch |
| Connect ACCEPT in the ledger of the previous step with another close time (completed) | REJECTED close-time-mismatch |
| Connect ACCEPT without time bounds (completed) | REJECTED anchor-unbounded |
| Connect CONTRIBUTE with maxTime zero (completed) | REJECTED anchor-unbounded |
| Connect REQUEST with maxTime zero (agreement) | REJECTED anchor-unbounded |
| Connect REQUEST with maxTime zero (completed) | REJECTED anchor-unbounded |
| Connect ACCEPT declared exactly at its bound (completed) | CHECKED OFFLINE |
| Connect ACCEPT declared after its own bound (completed) | REJECTED close-after-bound |
| Connect CONTRIBUTE more than 7 days after the REQUEST (completed) | CHECKED OFFLINE |
| Connect REQUEST bumps the sequence (agreement) | REJECTED bump-not-zero |
| Connect REQUEST bumps the sequence (completed) | REJECTED bump-not-zero |
| Connect AGREE bumps the sequence (agreement) | REJECTED bump-not-zero |
| Connect AGREE bumps the sequence (completed) | REJECTED bump-not-zero |
| Connect CONTRIBUTE bumps the sequence (completed) | REJECTED bump-not-zero |
| Connect ACCEPT bumps the sequence (completed) | REJECTED bump-not-zero |
| Connect REQUEST names an account of 57 characters (agreement) | REJECTED invalid-receipt |
| Connect REQUEST names an account of 57 characters (completed) | REJECTED invalid-receipt |
| Connect REQUEST names its own signer (agreement) | REJECTED self-agreement |
| Connect REQUEST names its own signer (completed) | REJECTED self-agreement |
| Connect AGREE signed by a third account (agreement) | REJECTED agree-by-non-counterparty |
| Connect AGREE signed by a third account (completed) | REJECTED agree-by-non-counterparty |
| Connect AGREE signed by the requester (agreement) | REJECTED agree-by-non-counterparty |
| Connect AGREE signed by the requester (completed) | REJECTED agree-by-non-counterparty |
| Connect CONTRIBUTE signed by a third account (completed) | REJECTED contributor-changed |
| Connect ACCEPT signed by the contributor (completed) | REJECTED accept-by-non-requester |
| Connect AGREE anchored by another account (agreement) | REJECTED actor-source-mismatch |
| Connect AGREE anchored by another account (completed) | REJECTED actor-source-mismatch |
| Connect AGREE envelope signed by another key (agreement) | REJECTED actor-signature-invalid |
| Connect AGREE envelope signed by another key (completed) | REJECTED actor-signature-invalid |
| Connect AGREE paid by an account outside the policy (agreement) | REJECTED sponsor-mismatch |
| Connect AGREE paid by an account outside the policy (completed) | REJECTED sponsor-mismatch |
| Connect AGREE names a third account (agreement) | REJECTED counterparty-mismatch |
| Connect AGREE names a third account (completed) | REJECTED counterparty-mismatch |
| Connect CONTRIBUTE names a third account (completed) | REJECTED counterparty-mismatch |
| Connect ACCEPT names its own signer (completed) | REJECTED counterparty-mismatch |
| Connect AGREE on other terms (agreement) | REJECTED terms-changed |
| Connect AGREE on other terms (completed) | REJECTED terms-changed |
| Connect CONTRIBUTE on other terms (completed) | REJECTED terms-changed |
| Connect ACCEPT on other terms (completed) | REJECTED terms-changed |
| Connect Published terms altered (agreement) | REJECTED terms-digest-mismatch |
| Connect Published terms altered (completed) | REJECTED terms-digest-mismatch |
| Connect Index and terms file replaced together (agreement) | REJECTED terms-digest-mismatch |
| Connect Index and terms file replaced together (completed) | REJECTED terms-digest-mismatch |
| Connect Terms name another requester (agreement) | REJECTED terms-party-mismatch |
| Connect Terms name another requester (completed) | REJECTED terms-party-mismatch |
| Connect Terms name another contributor (agreement) | REJECTED terms-party-mismatch |
| Connect Terms name another contributor (completed) | REJECTED terms-party-mismatch |
| Connect Terms for another network (agreement) | REJECTED terms-party-mismatch |
| Connect Terms for another network (completed) | REJECTED terms-party-mismatch |
| Connect Pubnet vector, generated accounts, sponsor outside the policy (agreement) | REJECTED sponsor-mismatch |
| Connect Pubnet vector, generated accounts, sponsor outside the policy (completed) | REJECTED sponsor-mismatch |
| Connect Pubnet vector with terms for testnet (agreement) | REJECTED terms-party-mismatch |
| Connect Pubnet vector with terms for testnet (completed) | REJECTED terms-party-mismatch |
| Connect Terms with a trailing newline (agreement) | REJECTED noncanonical-terms |
| Connect Terms with a trailing newline (completed) | REJECTED noncanonical-terms |
| Connect Terms with a duplicate key (agreement) | REJECTED duplicate-json-key |
| Connect Terms with a duplicate key (completed) | REJECTED duplicate-json-key |
| Connect Terms with an extra field (agreement) | REJECTED invalid-terms |
| Connect Terms with an extra field (completed) | REJECTED invalid-terms |
| Connect Terms directory missing (agreement) | REJECTED missing-terms |
| Connect Terms directory missing (completed) | REJECTED missing-terms |
| Connect Terms filed under another digest (agreement) | REJECTED unexpected-package-file |
| Connect Terms filed under another digest (completed) | REJECTED unexpected-package-file |
| Connect Second terms file (agreement) | REJECTED unexpected-package-file |
| Connect Second terms file (completed) | REJECTED unexpected-package-file |
| Connect AGREE chain is another REQUEST (agreement) | REJECTED agree-wrong-request |
| Connect AGREE chain is another REQUEST (completed) | REJECTED agree-wrong-request |
| Connect AGREE prev is another REQUEST (agreement) | REJECTED agree-wrong-request |
| Connect AGREE prev is another REQUEST (completed) | REJECTED agree-wrong-request |
| Connect AGREE subject is another REQUEST (agreement) | REJECTED agree-wrong-request |
| Connect AGREE subject is another REQUEST (completed) | REJECTED agree-wrong-request |
| Connect REQUEST alone (completed) | REJECTED missing-agree |
| Connect CONTRIBUTE without an AGREE (completed) | REJECTED missing-agree |
| Connect Second AGREE (completed) | REJECTED duplicate-agree |
| Connect Second REQUEST (completed) | REJECTED unexpected-kind |
| Connect ACCEPT before any delivery (completed) | REJECTED unexpected-kind |
| Connect CONTRIBUTE after the ACCEPT (completed) | REJECTED accept-not-last |
| Connect Second ACCEPT (completed) | REJECTED accept-not-last |
| Connect CONTRIBUTE for another chain (completed) | REJECTED wrong-chain |
| Connect CONTRIBUTE with a broken link (completed) | REJECTED broken-prev |
| Connect ACCEPT of the AGREE (completed) | REJECTED accept-subject-not-in-chain |
| Connect AGREE first (agreement) | REJECTED first-not-request |
| Connect AGREE first (completed) | REJECTED first-not-request |
| Connect Agreement with a delivery and no ACCEPT (completed) | CHECKED OFFLINE |
| Connect Two deliveries (completed) | CHECKED OFFLINE |
| Connect Wrong root (agreement) | REJECTED wrong-chain-root |
| Connect Wrong root (completed) | REJECTED wrong-chain-root |
| Connect REQUEST with evidence (agreement) | REJECTED invalid-receipt |
| Connect REQUEST with evidence (completed) | REJECTED invalid-receipt |
| Connect AGREE with evidence (agreement) | REJECTED invalid-receipt |
| Connect AGREE with evidence (completed) | REJECTED invalid-receipt |
| Connect CONTRIBUTE with a reference (completed) | CHECKED OFFLINE |
| Connect AGREE with an extra field (agreement) | REJECTED invalid-receipt |
| Connect AGREE with an extra field (completed) | REJECTED invalid-receipt |
| Connect AGREE with a version 1 kind (agreement) | REJECTED invalid-receipt |
| Connect AGREE with a version 1 kind (completed) | REJECTED invalid-receipt |
| Connect AGREE with the requester role (agreement) | REJECTED wrong-role |
| Connect AGREE with the requester role (completed) | REJECTED wrong-role |
| Connect AGREE with a statement over 1000 characters (agreement) | REJECTED invalid-receipt |
| Connect AGREE with a statement over 1000 characters (completed) | REJECTED invalid-receipt |
| Connect AGREE altered after signing (agreement) | REJECTED receipt-digest-mismatch |
| Connect AGREE altered after signing (completed) | REJECTED receipt-digest-mismatch |
| Connect AGREE with a trailing newline (agreement) | REJECTED noncanonical-json |
| Connect AGREE with a trailing newline (completed) | REJECTED noncanonical-json |
| Connect Version 1 receipt in a version 2 package (agreement) | REJECTED mixed-version |
| Connect Version 1 receipt in a version 2 package (completed) | REJECTED mixed-version |
| Connect Entry with an assignment (agreement) | REJECTED invalid-manifest-entry |
| Connect Entry with an assignment (completed) | REJECTED invalid-manifest-entry |
| Connect Entry without an application order (agreement) | REJECTED invalid-manifest-entry |
| Connect Entry without an application order (completed) | REJECTED invalid-manifest-entry |
| Connect Application order zero (agreement) | REJECTED invalid-transaction-entry |
| Connect Application order zero (completed) | REJECTED invalid-transaction-entry |
| Connect Negative application order (agreement) | REJECTED invalid-transaction-entry |
| Connect Negative application order (completed) | REJECTED invalid-transaction-entry |
| Connect Fractional application order (agreement) | REJECTED invalid-transaction-entry |
| Connect Fractional application order (completed) | REJECTED invalid-transaction-entry |
| Connect Application order as text (agreement) | REJECTED invalid-transaction-entry |
| Connect Application order as text (completed) | REJECTED invalid-transaction-entry |
| Connect Unsupported index version (agreement) | REJECTED unsupported-version |
| Connect Unsupported index version (completed) | REJECTED unsupported-version |
| Connect Index version as text (agreement) | REJECTED unsupported-version |
| Connect Index version as text (completed) | REJECTED unsupported-version |
| Connect Index without the terms digest (agreement) | REJECTED invalid-index |
| Connect Index without the terms digest (completed) | REJECTED invalid-index |
| Connect Index with a terms digest in capitals (agreement) | REJECTED invalid-index |
| Connect Index with a terms digest in capitals (completed) | REJECTED invalid-index |
| Connect Index with a list of terms digests (agreement) | REJECTED invalid-index |
| Connect Index with a list of terms digests (completed) | REJECTED invalid-index |
| Connect Index labeled version 1 (agreement) | REJECTED too-many-entries |
| Connect Index labeled version 1 (completed) | REJECTED too-many-entries |
| Connect Unexpected file (agreement) | REJECTED unexpected-package-file |
| Connect Unexpected file (completed) | REJECTED unexpected-package-file |
| Connect pubnet package with a generated sponsor in the policy, offline (agreement) | CHECKED OFFLINE |
| Connect pubnet package with a generated sponsor in the policy, offline (completed) | CHECKED OFFLINE |
| Connect pubnet package with a generated sponsor in the policy, against Horizon (agreement) | VERIFIED |
| Connect pubnet package with a generated sponsor in the policy, against Horizon (completed) | VERIFIED |
| Connect against Horizon (agreement) | VERIFIED |
| Connect against Horizon (completed) | VERIFIED |
| Connect against Horizon and RPC (agreement) | VERIFIED |
| Connect against Horizon and RPC (completed) | VERIFIED |
| Connect without a network (agreement) | CHECKED OFFLINE |
| Connect without a network (completed) | CHECKED OFFLINE |
| Connect with Horizon down (agreement) | UNAVAILABLE |
| Connect with Horizon down (completed) | UNAVAILABLE |
| Connect with Horizon down and RPC asked (agreement) | UNAVAILABLE |
| Connect with Horizon down and RPC asked (completed) | UNAVAILABLE |
| Connect with Horizon down for one step (agreement) | UNAVAILABLE |
| Connect with Horizon down for one step (completed) | UNAVAILABLE |
| Connect with Horizon down for one step and another step missing (agreement) | REJECTED transaction-not-found |
| Connect with Horizon down for one step and another step missing (completed) | REJECTED transaction-not-found |
| Connect Horizon close time of the AGREE differs (agreement) | REJECTED horizon-mismatch |
| Connect Horizon close time of the AGREE differs (completed) | REJECTED horizon-mismatch |
| Connect AGREE failed on the network (agreement) | REJECTED transaction-failed |
| Connect AGREE failed on the network (completed) | REJECTED transaction-failed |
| Connect RPC does not retain a step (agreement) | VERIFIED |
| Connect RPC does not retain a step (completed) | VERIFIED |
| Connect RPC is down (agreement) | VERIFIED |
| Connect RPC is down (completed) | VERIFIED |
| Connect RPC answers with an error (agreement) | VERIFIED |
| Connect RPC answers with an error (completed) | VERIFIED |
| Connect Horizon answers without end (agreement) | UNAVAILABLE |
| Connect Horizon answers without end (completed) | UNAVAILABLE |
| Connect RPC answers without end (agreement) | VERIFIED |
| Connect RPC answers without end (completed) | VERIFIED |
| Connect RPC answers without applicationOrder (agreement) | VERIFIED |
| Connect RPC answers without applicationOrder (completed) | VERIFIED |
| Connect RPC answers without envelopeXdr (agreement) | VERIFIED |
| Connect RPC answers without envelopeXdr (completed) | VERIFIED |
| Connect RPC answers without ledger (agreement) | VERIFIED |
| Connect RPC answers without ledger (completed) | VERIFIED |
| Connect RPC application order differs (agreement) | REJECTED rpc-mismatch |
| Connect RPC application order differs (completed) | REJECTED rpc-mismatch |
| Connect RPC ledger differs (agreement) | REJECTED rpc-mismatch |
| Connect RPC ledger differs (completed) | REJECTED rpc-mismatch |
| Connect RPC envelope differs (agreement) | REJECTED rpc-mismatch |
| Connect RPC envelope differs (completed) | REJECTED rpc-mismatch |
| Connect RPC reports a failure (agreement) | REJECTED rpc-mismatch |
| Connect RPC reports a failure (completed) | REJECTED rpc-mismatch |
| Connect no receipts | REJECTED empty |
| Connect empty terms directory | REJECTED missing-terms |
| Connect terms is a file | REJECTED unsafe-directory |
| Version 2 receipt in a version 1 package | REJECTED mixed-version |
| Version 1 package with a terms directory | REJECTED unexpected-package-file |
| RPC together with offline | REJECTED usage |
| RPC over plain HTTP | REJECTED usage |
| RPC that is not a URL | REJECTED usage |

## Removed guards (70/70 killed)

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
| unsupported-version | Unsupported version 3 index |
| missing-terms | Connect Terms directory missing (agreement) |
| unexpected-package-file | Connect Terms filed under another digest (agreement) |
| missing-terms | Connect empty terms directory |
| terms-digest-mismatch | Connect Published terms altered (agreement) |
| unexpected-package-file | Unexpected package file |
| invalid-index | Unsafe root digest |
| invalid-index | Connect Index with a terms digest in capitals (agreement) |
| wrong-network | Unknown network |
| package-network-mismatch | Testnet package filed as mainnet |
| package-root-mismatch | Batch directory misnamed |
| expected-network-mismatch | Wrong expected network |
| expected-root-mismatch | Wrong expected root |
| transaction-count-mismatch | Incomplete transaction list |
| invalid-manifest-entry | Unexpected manifest field |
| invalid-transaction-entry | Connect Application order zero (agreement) |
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
| mixed-version | Version 2 receipt in a version 1 package |
| receipt-digest-mismatch | Changed receipt |
| wrong-role | Index role mismatch |
| receipt-index-mismatch | Receipt metadata mismatch |
| chain-rules | Reordered steps |
| contributor-is-requester | Contributor is requester |
| wrong-chain-root | Wrong chain root |
| incomplete-chain | Cut step |
| chain-rules | Connect Terms name another requester (agreement) |
| anchor-order-mismatch | Decreasing ledger |
| chain-rules | Connect AGREE closes 604801 seconds after the REQUEST (agreement) |
| transaction-not-found | Missing Horizon transaction |
| transaction-failed | Failed transaction |
| horizon-mismatch | Horizon ledger mismatch |
| rpc-mismatch | Connect RPC application order differs (agreement) |
| usage | Missing command path |
| usage | Unsupported expected network |
| usage | Malformed expected root |
| usage | RPC together with offline |
| invalid-batch | Empty batch |

## Condition and coverage mutants (141/146 killed)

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
| delivery permission only in version 1 | Connect Entry with an assignment (agreement) |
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
| index version | Unsupported version 3 index |
| version 2 index under version 1 rules | Index version mismatch |
| no second attempt under version 1 rules | Connect valid (agreement) |
| terms directory only in version 2 | Version 1 package with a terms directory |
| closed list of files in version 2 | Connect Unexpected file (agreement) |
| index terms digest type | Connect Index with a list of terms digests (agreement) |
| index terms digest format | Connect Index with a terms digest in capitals (agreement) |
| terms file name | Connect Second terms file (agreement) |
| terms file digest | Connect Published terms altered (agreement) |
| receipt version read from the receipt | Version 2 receipt in a version 1 package |
| application order is an integer | Connect Fractional application order (agreement) |
| application order is positive | Connect Negative application order (agreement) |
| application order is not zero | Connect Application order zero (agreement) |
| application order may be one | Connect First transaction of its ledger (agreement) |
| terms matched to the chain | Connect Index and terms file replaced together (agreement) |
| signed bound read from the envelope | Connect valid (agreement) |
| signed bumpTo read from the envelope | Connect AGREE bumps the sequence (agreement) |
| a rejection outweighs a missing answer | Connect with Horizon down for one step and another step missing (agreement) |
| every step asked | Connect AGREE failed on the network (agreement) |
| RPC known status | Connect RPC does not retain a step (agreement) |
| RPC envelope present | Connect RPC answers without envelopeXdr (agreement) |
| RPC ledger present | Connect RPC answers without ledger (agreement) |
| RPC application order present | Connect RPC answers without applicationOrder (agreement) |
| RPC success | Connect RPC reports a failure (agreement) |
| RPC envelope | Connect RPC envelope differs (agreement) |
| RPC ledger | Connect RPC ledger differs (agreement) |
| RPC application order | Connect RPC application order differs (agreement) |
| RPC outage keeps the verdict | Connect RPC is down (agreement) |
| mixed batch keeps the checks made | Version 1 and version 2 packages with Horizon down |
| first outage ends a version 1 run | Batch outage before a failed package |
| RPC needs a network | RPC together with offline |
| RPC endpoint protocol | RPC over plain HTTP |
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
| RPC redirect refusal | Connect against Horizon and RPC (agreement) |
| RPC only after inclusion | Connect with Horizon down and RPC asked (agreement) |
| Horizon answers do not cover the order inside a ledger | Connect against Horizon (agreement) |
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

## Connect rule mutants in src/connect.js (78/80 killed)

A mutant counts as killed only when every package of the case detects it, the partial one and the complete one.

| Mutation | Tests or survivor explanation |
| --- | --- |
| receipt version | Survived: The verifier compares the version of every receipt with the index before it calls this module. test/contributions-connect.test.js covers this condition. |
| closed list of fields | Connect AGREE with an extra field (agreement); Connect AGREE with an extra field (completed) |
| known kind | Connect AGREE with a version 1 kind (agreement); Connect AGREE with a version 1 kind (completed) |
| role of the kind | Connect AGREE with the requester role (agreement); Connect AGREE with the requester role (completed) |
| no evidence before the work | Connect AGREE with evidence (agreement); Connect AGREE with evidence (completed) |
| no evidence on the request | Connect REQUEST with evidence (agreement); Connect REQUEST with evidence (completed) |
| evidence allowed later | Connect CONTRIBUTE with a reference (completed) |
| whole counterparty key | Connect REQUEST names an account of 57 characters (agreement); Connect REQUEST names an account of 57 characters (completed) |
| two different accounts | Connect REQUEST names its own signer (agreement); Connect REQUEST names its own signer (completed) |
| canonical receipt bytes | Connect AGREE with a trailing newline (agreement); Connect AGREE with a trailing newline (completed) |
| starts with a request | Connect AGREE first (agreement); Connect AGREE first (completed) |
| agreement second | Connect CONTRIBUTE without an AGREE (completed) |
| agreement present | Connect REQUEST alone (completed) |
| agreement by the named account | Connect AGREE signed by a third account (agreement); Connect AGREE signed by a third account (completed); Connect AGREE signed by the requester (agreement); Connect AGREE signed by the requester (completed) |
| agreement chain link | Connect AGREE chain is another REQUEST (agreement); Connect AGREE chain is another REQUEST (completed) |
| agreement prev link | Connect AGREE prev is another REQUEST (agreement); Connect AGREE prev is another REQUEST (completed) |
| agreement subject link | Connect AGREE subject is another REQUEST (agreement); Connect AGREE subject is another REQUEST (completed) |
| one agreement | Connect Second AGREE (completed) |
| one request | Connect Second REQUEST (completed) |
| chain identifier | Connect CONTRIBUTE for another chain (completed) |
| previous receipt | Connect CONTRIBUTE with a broken link (completed) |
| delivery by the named account | Connect CONTRIBUTE signed by a third account (completed) |
| acceptance last | Connect CONTRIBUTE after the ACCEPT (completed) |
| acceptance after a delivery | Connect ACCEPT before any delivery (completed) |
| acceptance by the requester | Connect ACCEPT signed by the contributor (completed) |
| acceptance of a delivery | Connect ACCEPT of the AGREE (completed) |
| other account of the pair (AGREE names a third account) | Connect AGREE names a third account (agreement); Connect AGREE names a third account (completed) |
| other account of the pair (CONTRIBUTE names a third account) | Connect CONTRIBUTE names a third account (completed) |
| same terms on AGREE | Connect AGREE on other terms (agreement); Connect AGREE on other terms (completed) |
| same terms on CONTRIBUTE | Connect CONTRIBUTE on other terms (completed) |
| same terms on ACCEPT | Connect ACCEPT on other terms (completed) |
| an agreement is not completed | Connect Agreement with a delivery and no ACCEPT (completed) |
| a completed chain is not an agreement | Connect Two deliveries (completed) |
| published terms are the signed terms | Connect Index and terms file replaced together (agreement); Connect Index and terms file replaced together (completed) |
| terms requester | Connect Terms name another requester (agreement); Connect Terms name another requester (completed) |
| terms contributor | Connect Terms name another contributor (agreement); Connect Terms name another contributor (completed) |
| terms network | Connect Terms for another network (agreement); Connect Terms for another network (completed) |
| terms network is the one of the package | Connect pubnet package with a generated sponsor in the policy, offline (agreement); Connect pubnet package with a generated sponsor in the policy, offline (completed); Connect pubnet package with a generated sponsor in the policy, against Horizon (agreement); Connect pubnet package with a generated sponsor in the policy, against Horizon (completed) |
| terms network is the one of the package, published vector | Connect Pubnet vector, generated accounts, sponsor outside the policy (agreement); Connect Pubnet vector, generated accounts, sponsor outside the policy (completed); Connect Pubnet vector with terms for testnet (agreement); Connect Pubnet vector with terms for testnet (completed) |
| close time present | Survived: The verifier rejects a malformed close time before it calls this module. test/contributions-connect.test.js covers this condition. |
| bumpTo is zero on REQUEST | Connect REQUEST bumps the sequence (agreement); Connect REQUEST bumps the sequence (completed) |
| bumpTo is zero on AGREE | Connect AGREE bumps the sequence (agreement); Connect AGREE bumps the sequence (completed) |
| bumpTo is zero on CONTRIBUTE | Connect CONTRIBUTE bumps the sequence (completed) |
| bumpTo is zero on ACCEPT | Connect ACCEPT bumps the sequence (completed) |
| one close time per ledger | Connect Same ledger with two close times (agreement); Connect Same ledger with two close times (completed) |
| order by close time | Connect AGREE closes before the REQUEST (agreement); Connect AGREE closes before the REQUEST (completed) |
| order by ledger | Connect AGREE in an earlier ledger (agreement); Connect AGREE in an earlier ledger (completed); Connect AGREE in an earlier ledger, in the same second (agreement); Connect AGREE in an earlier ledger, in the same second (completed) |
| order inside a ledger | Connect AGREE in the same ledger, applied before (agreement); Connect AGREE in the same ledger, applied before (completed) |
| strict order inside a ledger | Connect AGREE in the same ledger with the same application order (agreement); Connect AGREE in the same ledger with the same application order (completed) |
| order inside a ledger only there | Connect valid (agreement); Connect valid (completed) |
| one close time per ledger on CONTRIBUTE | Connect CONTRIBUTE in the ledger of the previous step with another close time (completed) |
| order on CONTRIBUTE (in an earlier ledger) | Connect CONTRIBUTE in an earlier ledger (completed) |
| order on CONTRIBUTE (closes before the previous step) | Connect CONTRIBUTE closes before the previous step (completed) |
| order on CONTRIBUTE (in the ledger of the previous step, applied before) | Connect CONTRIBUTE in the ledger of the previous step, applied before (completed) |
| order on CONTRIBUTE (in the ledger of the previous step with the same application order) | Connect CONTRIBUTE in the ledger of the previous step with the same application order (completed) |
| bounded CONTRIBUTE (without time bounds) | Connect CONTRIBUTE without time bounds (completed) |
| bounded CONTRIBUTE (with maxTime zero) | Connect CONTRIBUTE with maxTime zero (completed) |
| close within the bound on CONTRIBUTE | Connect CONTRIBUTE declared after its own bound (completed) |
| close may equal the bound on CONTRIBUTE | Connect CONTRIBUTE declared exactly at its bound (completed) |
| one close time per ledger on ACCEPT | Connect ACCEPT in the ledger of the previous step with another close time (completed) |
| order on ACCEPT (in an earlier ledger) | Connect ACCEPT in an earlier ledger (completed) |
| order on ACCEPT (closes before the previous step) | Connect ACCEPT closes before the previous step (completed) |
| order on ACCEPT (in the ledger of the previous step, applied before) | Connect ACCEPT in the ledger of the previous step, applied before (completed) |
| order on ACCEPT (in the ledger of the previous step with the same application order) | Connect ACCEPT in the ledger of the previous step with the same application order (completed) |
| bounded ACCEPT (without time bounds) | Connect ACCEPT without time bounds (completed) |
| bounded ACCEPT (with maxTime zero) | Connect ACCEPT with maxTime zero (completed) |
| close within the bound on ACCEPT | Connect ACCEPT declared after its own bound (completed) |
| close may equal the bound on ACCEPT | Connect ACCEPT declared exactly at its bound (completed) |
| order only between the first two steps | Connect ACCEPT in an earlier ledger (completed) |
| one close time per ledger only on the agreement | Connect CONTRIBUTE in the ledger of the previous step with another close time (completed) |
| limit of 7 days | Connect AGREE closes 604801 seconds after the REQUEST (agreement); Connect AGREE closes 604801 seconds after the REQUEST (completed); Connect AGREE closes 604801 seconds after the REQUEST with a later bound (agreement); Connect AGREE closes 604801 seconds after the REQUEST with a later bound (completed) |
| limit is inclusive | Connect AGREE closes 604800 seconds after the REQUEST (agreement); Connect AGREE closes 604800 seconds after the REQUEST (completed); Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (agreement); Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (completed) |
| limit in seconds | Connect AGREE closes 604800 seconds after the REQUEST (agreement); Connect AGREE closes 604800 seconds after the REQUEST (completed); Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (agreement); Connect AGREE closes 604800 seconds after the REQUEST, with a fraction (completed) |
| limit only for the agreement | Connect CONTRIBUTE more than 7 days after the REQUEST (completed) |
| bounded agreement (AGREE with maxTime zero) | Connect AGREE with maxTime zero (agreement); Connect AGREE with maxTime zero (completed) |
| bounded agreement (AGREE without time bounds) | Connect AGREE without time bounds (agreement); Connect AGREE without time bounds (completed) |
| agreement bound within the limit | Connect AGREE bound one second over the limit (agreement); Connect AGREE bound one second over the limit (completed) |
| agreement bound may equal the limit | Connect AGREE closes 604799 seconds after the REQUEST (agreement); Connect AGREE closes 604799 seconds after the REQUEST (completed) |
| bounded anchor | Connect ACCEPT with maxTime zero (completed) |
| close within the bound | Connect CONTRIBUTE declared after its own bound (completed) |
