# Vespi Contributions | final acceptance report

## Summary

Vespi Contributions delivered a workflow for signed, shareable and verifiable receipts on Stellar Mainnet. Three eligible outside pairs completed it. We published canonical receipts, verification results and a tagged release. A reviewer outside the team and Tellus reproduced verification, and an outside evaluator assessed how completed receipts could help them. The team’s Week 2 reference and a separate chain involving a team member were not counted in the pilot.

## Acceptance criteria and evidence

| # | Criterion | Evidence |
| --- | --- | --- |
| 1 | Three complete Mainnet chains from three eligible outside pairs | [Pilot Receipts](https://github.com/andresanemic/vespi/tree/instawards-2026-week-4/contributions/receipts/mainnet) |
| 2 | Each step signed by the right person from their own account | [Signature Evidence](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/verifier/PILOT_RESULTS.md) |
| 3 | Accessible public result pages and full receipts | [Receipt Index](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/docs/INSTAWARDS_ACCEPTANCE_REPORT.md#pilot-receipt-checks) |
| 4 | One-command independent verification | [Pilot Verification](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/verifier/PILOT_RESULTS.md) |
| 5 | At least ten adversarial cases rejected | [Adversarial Results](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/verifier/RESULTS.md) |
| 6 | Linux, macOS and Windows CI | [CI on Linux, macOS and Windows](https://github.com/andresanemic/vespi/actions/workflows/ci.yml?query=branch%3Amaster) |
| 7 | Outside evaluator’s published assessment of completed receipts | [Evaluator assessment](https://docs.google.com/document/d/1wLvntvlbVzt2ky2jEa3zExHl3m518x8S2eIzFusjRmM/edit) |
| 8 | Eligible independent reproduction from a clean checkout | [Independent Reproduction](https://github.com/andresanemic/vespi/issues/3#issuecomment-7316860421) |
| 9 | Tagged public release with instructions | [Release](https://github.com/andresanemic/vespi/releases/tag/instawards-2026-week-4) · [README (EN)](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/contributions/README.md) · [Quick start (ES)](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/contributions/guia-rapida-es.md) |

## Pilot receipt checks

For each consented chain, we checked that the requester and contributor used different accounts, that the required author signed each step, and that each transaction and digest belonged to the same chain. We checked the exports against Mainnet and made the public result pages available. We did not use a wallet test, a team demonstration or a synthetic profile as proof of an external pair.

| Case | Complete public chain | REQUEST transaction | CONTRIBUTE transaction | ACCEPT transaction |
| --- | --- | --- | --- | --- |
| External pair 1 | https://vespi.xyz/app/cadena/9c15a650b4fce06481061e5d37fb75809e69552d48711d626b70a18f59bf708a?network=mainnet | https://horizon.stellar.org/transactions/7a0a1d526740c44127977e405a2485c94b8085b1ac6e2087a15ed5e5c27b13df | https://horizon.stellar.org/transactions/11268d195a39e77ba536244397485dfbd89eb49a78cb939de038264635a81ab8 | https://horizon.stellar.org/transactions/27de87161a1d32f22362fd81ca50a1e6ca694b3a445a98041a5e392efe7a04ce |
| External pair 2 | https://vespi.xyz/app/cadena/ac4aed74b6453ca74b0888d6a87b69329d56b4288859dea12bf24031de16865b?network=mainnet | https://horizon.stellar.org/transactions/e3c92f4c8daf875fef559d1e58a76947432129c776e26a63abe39ebfab233321 | https://horizon.stellar.org/transactions/8b04546cc9801ee570289b08383475e6562e7f3757e3e8f28be714985e5174ca | https://horizon.stellar.org/transactions/35579ee1b88bbb728b3365f92f9490ec7483a27fd3b7e7a81f10badce448e00a |
| External pair 3 | https://vespi.xyz/app/cadena/465c66a164fbd5ec3024b48a54660138bf29217f78f935e1de8374ecf41f53d7?network=mainnet | https://horizon.stellar.org/transactions/96fbef1a9c123c00fd559be1040e06da35056d46b9058d135521609176a50aa7 | https://horizon.stellar.org/transactions/d7c1e87b7da00d1217cbc60519a3be60952889d74452d2746b8798f0acf7ea83 | https://horizon.stellar.org/transactions/95dd71b80a4d07a8c19b7f7138c364b0107e9111e9bdcc83a69a0b7bd8843a1f |

## Outside assessment and verification

Karen Giannetto, an independent evaluator outside the Vespi team, reviewed two completed receipts and described a concrete use: “I would use it for help requests and to keep a record of the small contributions people in the tech community make to one another. That help is often forgotten, and it is good that it gets recorded and acknowledged by both sides.” (translated from Spanish). The evaluator agreed to publish their name and answers. [Evaluator assessment](https://docs.google.com/document/d/1wLvntvlbVzt2ky2jEa3zExHl3m518x8S2eIzFusjRmM/edit)

That assessment addressed usefulness. The independent reproduction addressed a separate question: whether another person outside the Vespi team and Tellus could reproduce verification from a clean checkout. [Independent reproduction](https://github.com/andresanemic/vespi/issues/3#issuecomment-7316860421)

## Limits and public handoff

Verification matched the signed record to Stellar; it did not judge whether the contribution was useful or measure adoption. The pilot covered three pairs. The focus group and simulations helped frame the work but did not count as pilot completions or independent validation.

[App](https://vespi.xyz/app) · [Week 4 changelog](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/CHANGELOG.md#instawards-chile--week-4)
