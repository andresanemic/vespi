# Week 4 pilot verification

Each pilot chain in `contributions/receipts/mainnet/` was checked from this repository against Stellar Horizon (mainnet) with:

```sh
cd verifier && npm ci
node verify.mjs --network mainnet --root ROOT ../contributions/receipts/mainnet/ROOT
```

## Pilot chain 01

```text
VERIFIED
Network: stellar:pubnet
Root: 9c15a650b4fce06481061e5d37fb75809e69552d48711d626b70a18f59bf708a
Delivery permission: none in package
Sponsor policy: repository policy (verifier/policy.json) | 10000 stroops per transaction | 2026-11-23T00:00:00.000Z to 2026-12-20T23:59:59.000Z UTC
REQUEST (requester) GAZM7COPXMWYUVHDERJFPKJQNZCUK63UQ34RDIJMHLX7336EGH6SR6AP | transaction 7a0a1d526740c44127977e405a2485c94b8085b1ac6e2087a15ed5e5c27b13df | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
CONTRIBUTE (contributor) GDCL6A3MHCKPD3M2G3NEAIDNNWWM3OUIN5YIDOZ4FZDOAJFB4PYRHIWU | transaction 11268d195a39e77ba536244397485dfbd89eb49a78cb939de038264635a81ab8 | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
ACCEPT (requester) GAZM7COPXMWYUVHDERJFPKJQNZCUK63UQ34RDIJMHLX7336EGH6SR6AP | transaction 27de87161a1d32f22362fd81ca50a1e6ca694b3a445a98041a5e392efe7a04ce | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
Work quality, factual claims, account holders’ identities, and attendance are outside scope. Delivery consent is outside scope for packages without signed permission.
```

## Pilot chain 02

```text
VERIFIED
Network: stellar:pubnet
Root: ac4aed74b6453ca74b0888d6a87b69329d56b4288859dea12bf24031de16865b
Delivery permission: none in package
Sponsor policy: repository policy (verifier/policy.json) | 10000 stroops per transaction | 2026-11-23T00:00:00.000Z to 2026-12-20T23:59:59.000Z UTC
REQUEST (requester) GC2RKHFZV44FIYU7R2RN5YFMTGFMEAANG756I4FFRQGSGT2SXSRETVDH | transaction e3c92f4c8daf875fef559d1e58a76947432129c776e26a63abe39ebfab233321 | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
CONTRIBUTE (contributor) GBE4Q4Y5M55DNU4U6FVK3CW34UTG24FLMG6RYFSWPLTB6HOBNR32NS5L | transaction 8b04546cc9801ee570289b08383475e6562e7f3757e3e8f28be714985e5174ca | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
ACCEPT (requester) GC2RKHFZV44FIYU7R2RN5YFMTGFMEAANG756I4FFRQGSGT2SXSRETVDH | transaction 35579ee1b88bbb728b3365f92f9490ec7483a27fd3b7e7a81f10badce448e00a | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
Work quality, factual claims, account holders’ identities, and attendance are outside scope. Delivery consent is outside scope for packages without signed permission.
```

## Pilot chain 03

```text
VERIFIED
Network: stellar:pubnet
Root: 465c66a164fbd5ec3024b48a54660138bf29217f78f935e1de8374ecf41f53d7
Delivery permission: none in package
Sponsor policy: repository policy (verifier/policy.json) | 10000 stroops per transaction | 2026-11-23T00:00:00.000Z to 2026-12-20T23:59:59.000Z UTC
REQUEST (requester) GC2RKHFZV44FIYU7R2RN5YFMTGFMEAANG756I4FFRQGSGT2SXSRETVDH | transaction 96fbef1a9c123c00fd559be1040e06da35056d46b9058d135521609176a50aa7 | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
CONTRIBUTE (contributor) GDZHJZFBY7JSFKUXPRJPSL6NAS5DV7QKZLPHEBE5J3BK2EMBJJN4PVR4 | transaction d7c1e87b7da00d1217cbc60519a3be60952889d74452d2746b8798f0acf7ea83 | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
ACCEPT (requester) GC2RKHFZV44FIYU7R2RN5YFMTGFMEAANG756I4FFRQGSGT2SXSRETVDH | transaction 95dd71b80a4d07a8c19b7f7138c364b0107e9111e9bdcc83a69a0b7bd8843a1f | sponsor GDS6AO6UEHXO6SFG7R4HQS5KN7RMFUPMAQLHJA7CD7ZFNELWACINCO36
Work quality, factual claims, account holders’ identities, and attendance are outside scope. Delivery consent is outside scope for packages without signed permission.
```
