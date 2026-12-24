# Changelog

## Vespi Connect · Instawards 2 · Week 2

December 18–24, 2026 · Evidence checked through December 24, 2026

Last week you could post what you need and see who wanted to help. This week two people can agree on the work before it starts. On your need, you choose one person and write down what you're asking for, by when, and how it will be reviewed. You sign it from your own Stellar account. The person you chose reads the same terms and accepts them with their own signature, or says no.

Agreements are signed on Stellar testnet for now. An agreement says that two people agreed. It doesn't say the work was done, and the app and the verifier keep the two apart.

### Added

- **Choosing a person.** My needs shows who's interested, with their notes. You pick one, and nobody else is told unless the agreement is confirmed.
- **Agreeing on the terms.** You write the request, the day it's due and how it will be reviewed. Both people see the same day, wherever they live. Before each signature, the app shows the terms, the network, and what will be visible on Stellar.
- **Saying no.** The person you chose can decline and add a private note. The app shows it only to the two of you.
- **One agreement at a time.** If someone accepts while you're sending a new request, the one Stellar applied first counts. If the answer from the network is lost, the app keeps looking for that same signature and doesn't ask for another one while the first could still be confirmed. A request with no answer lapses after 7 days.
- **Closing, expiring and leaving work unfinished.** Each person sees what happened and what they can do next. Unfinished work never counts as a contribution.
- **Agreements in Home and My contributions.** Home shows what needs you first. When nothing does, it shows what's waiting on someone else, or needs where you could help.
- **Report a need.** Anyone can report one without an account, and we don't store who did. The team can hide a need and show it again, and its owner sees that it's hidden.
- **The verifier reads agreements.** It checks who signed, that both signed the same terms, and that the request came first. An agreement with no accepted delivery is reported as agreed, not completed. Packages from the first Instaward give the same result as before. [Verifier](https://github.com/andresanemic/vespi/blob/connect-2026-week-2/verifier/README.md).
- **A public, read-only API.** It lists needs published in Discover and gives references to published receipts. No account is needed, and the limit is about 120 requests per minute per IP. [API contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-2/docs/CONNECT_API_V1.md).
- **A local MCP server.** An AI assistant can find public needs, get a receipt reference and run the verifier on your own machine. It never signs, publishes or asks for a key. [Install guide](https://github.com/andresanemic/vespi/blob/connect-2026-week-2/mcp/vespi-connect/README.md).

### Changed

- **The guide has eight steps** and a new layout. It adds choosing who to work with and agreeing before you start. [Guide](https://vespi.xyz/guide).
- **Home shows a fifth step, Agreement,** when a contribution comes from a need.
- The tabs in My contributions fit on one line.

### Fixed

- Two quick taps on Create account could create two accounts. They now create one.
- The Spanish home page had an English title, and a link with `lang=EN` in capitals opened the app in Spanish. Both follow the language now.
- If you change the title of a need after signing, the agreement keeps the title it was signed under.
- When Home or My contributions can't load something, they say so. Before, they could say you had nothing to do.
- The verifier and the app stop reading an answer from Horizon or Stellar RPC at 4 MiB. An endless answer could fill the memory.

### Week 2 commitments

A row is complete when its evidence is public.

| Commitment | Status | Public evidence |
| --- | --- | --- |
| Request-to-agreement transition | Complete. Live in the app, on testnet | [The app](https://vespi.xyz/app) |
| Independent signatures | Complete. Each person signs from their own account | [Request](https://stellar.expert/explorer/testnet/tx/97f5a353f665845a4a8a636cc4aef927ac9f8fafb4a610ce68ff16928ecdcc38) · [Agreement](https://stellar.expert/explorer/testnet/tx/e7c70d0b9d023c01c44514c4f5ccc30dae0974882ce2f221bbaf9bdf6c423766) |
| Duplicate prevention | Complete. The results of the tests are public | [Agreement test results](https://github.com/andresanemic/vespi/releases/download/connect-2026-week-2/connect-week-2-agreement-tests.txt) |
| Public read-only API | Complete. Live | [Needs on testnet](https://vespi.xyz/api/connect/v1/needs?network=testnet) · [API contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-2/docs/CONNECT_API_V1.md) |
| Local MCP tools | Complete. You install it from this repository | [Install guide](https://github.com/andresanemic/vespi/blob/connect-2026-week-2/mcp/vespi-connect/README.md) · [CI](https://github.com/andresanemic/vespi/actions/workflows/ci.yml) |
| Testnet agreement and verifier output | Complete. Anyone can check it | [Testnet package](https://github.com/andresanemic/vespi/tree/connect-2026-week-2/contributions/receipts/testnet/cfe7be732b77c5fdb5a4343d9f7c2bafeed0b4e718d0ae7281d51b1feda54087) · [Verifier output](https://github.com/andresanemic/vespi/releases/download/connect-2026-week-2/connect-week-2-verifier-output.txt) |
| Adversarial and contract tests | Complete. The app tests come from our own CI | [Agreement test results](https://github.com/andresanemic/vespi/releases/download/connect-2026-week-2/connect-week-2-agreement-tests.txt) · [API test results](https://github.com/andresanemic/vespi/releases/download/connect-2026-week-2/connect-week-2-api-tests.txt) |

The app tests passed in CI on December 24, on the version of the app that is live. SHA-256 of the three files: agreement tests `d9657272d546d1d03da96407e8caeb3bf648610f8653b8680c8a1c3cb728989c`, API tests `b7d4d9ed2f1eaf0da098c21e3a92ab30c5bbc1682d3bee089bc7bcf0c44d7dfc`, verifier output `6a231bea7995264a1f82bcb45ce559b4c7146905ccd32ddf4c7e57d25275db28`.

### What we learned

**An update that would have failed quietly.** Before building the signature, we updated the Stellar SDK. The new version returns signatures and digests in a different format, and part of our code would have kept running with a different result and no error. One example: the check that recognizes a receipt's memo would have rejected every receipt. We compared 1,097 values from before and after, and they are identical. A separate AI agent, which hadn't done the update, repeated the comparison and got the same file. It also found seven places in the app where that mistake could come back and none of our automated checks would notice. The code there was right. Those seven signatures now have their own tests.

**A last check against Stellar's documentation.** From this week, before we publish, an AI agent that didn't build the work checks what we say about Stellar against Raven, a service that searches Stellar's documentation and ecosystem. On the public part, it checked 22 statements. One was wrong: we allowed a transaction to be number zero in its ledger, and the count starts at one. It also found something our guides didn't say: public servers keep about a year of history, so an old valid package can stop being confirmed online. Both are corrected. In the app, it checked 32 more. Three sentences people read promised something that wasn't exact. One said that nothing was recorded when a signature failed, and Stellar does keep a record of a failed attempt that reached the network. We rewrote the three. It had already shaped the design: when it's safe to ask a person to sign again, and saving the order of transactions when they're confirmed, because public servers keep it for about 7 days.

**A rule that protected people and could also hurt them.** We had added a limit: a signature without its order after 8 days was dropped. An AI agent reviewing that code found that this could erase an agreement both people had already signed. A signature that reached the network is now never dropped because of time.

### Limits

- Agreements are signed only on testnet. A first security review, done by an AI agent that didn't build the app, found nothing against publishing this week with mainnet closed. It asked for four changes before opening mainnet, among them that the app compare what you're about to sign with what it shows you. Mainnet opens after those changes, a second review and a testnet check of time bounds.
- Someone without an account can't open an agreement in the app yet. That view comes in Week 3, when people's agreements start to be published.
- The API and the MCP server don't list any Connect agreement yet, including the testnet one in this repository.
- The app's code is private. Its test results come from our own CI, and nobody outside the team can rerun them. The verifier, the MCP server and the testnet package can be checked by anyone.
- The testnet agreement was signed by accounts the team created for this test. No one outside the team has completed a Connect agreement yet. Our application plans that for Week 4.

### Next

Publishing agreements as evidence, the full four-step chain from need to acceptance, and the first team agreement on Stellar mainnet once the security review passes.

- Video: [Week 2 video, posted natively on X](https://x.com/andresanemic/status/2136135475438006543)
- X post: [https://x.com/andresanemic/status/2136135475438006543](https://x.com/andresanemic/status/2136135475438006543)

## Vespi Connect · Instawards Chile 2 · Week 1

December 7–11, 2026 · Updated December 18, 2026 · Evidence checked through December 18, 2026

In [our first Instaward](https://github.com/andresanemic/vespi/releases/tag/instawards-2026-week-4), three outside pairs recorded contributions on Stellar mainnet. Vespi Connect starts one step earlier. From this week, you can post what you need in [the app](https://vespi.xyz/app), find people by name or skill, and tell someone you'd like to help. You choose what others see: a need appears in Discover or only to people who have its link, and what you write on your profile stays private until you make it public. Receipts from the first Instaward are untouched, and so is the verifier that checks them.

We also wrote down and froze how two people will agree on the work before it starts. The person who posted a need names one contributor and the terms, and that contributor signs the agreement. That part is a reviewed specification for now. Signing it comes next week.

On December 14 we released an update to profiles and receipts. Your profile is now a card that you can download as an image, and the image shows only what you've made public. Each receipt is drawn as a card too. When a request of yours has no contributor yet, you can invite someone without leaving the screen you're on.

### Added

- **Needs.** Write what you need in one sentence, with the skills it takes, its language, an expiry date and, if there is one, a link to the project or service page it comes from. Before posting, you see it the way others will. Later you can edit it or close it, and My needs shows the people who responded, with their notes. For now, needs are posted on testnet. [Post a need](https://vespi.xyz/app/publicar).
- **Discover.** Open needs appear newest first, and anyone can read them without an account. You can search needs by topic, and people by name or by a skill they made public. People appear only after you type something, and no list is ordered by how many receipts someone has. [Discover](https://vespi.xyz/app/descubrir).
- **I'm interested.** On someone else's need, you can say you're interested and add a note. Only the person who posted the need sees your name and your note.
- **Profiles.** You can add what you do, the languages you speak, your availability, links to your projects and a profile image. Each field starts private and becomes public only when you choose, with one exception: a bee you pick as your image shows on your public profile unless you set it to private. You can also feature receipts from chains you signed, and anyone who opens your profile can follow one to its receipt and check it. [Your profile](https://vespi.xyz/app/perfil).
- **A profile card.** My profile is now a card with your image, your name, your Stellar account, what you do and the receipts you featured. For the image, you can pick one of twelve bees, upload a photo or keep your initial. Download card saves the card as an image that shows only what you've made public. Anyone who opens your public profile sees the same card.
- **Receipts as cards.** Each receipt is drawn as a card with what was asked, the two people, the date of the request, its latest step, the network and a QR code that leads to the full record. In My profile, your complete contributions appear as a gallery of these cards. On a public profile, featured receipts appear the same way, each with its state: delivery pending, acceptance pending or accepted by both people. Tapping a card opens it at full size, with View receipt and Create receipt image. A thumbnail in My records opens the same sheet. A card made on testnet is labeled "Testnet · rehearsal".
- **A welcome and a guide inside the app.** The first time you sign in, the app asks whether you're new and can walk you through your home screen in three steps. The Guide, in the header menu, starts from the four ways in: post a need, find where you can help, ask someone for help, or record what you did.
- **The agreement contract.** Connect receipts are version 2. The person who posted a need signs a request that names one contributor's Stellar account and the digest of the agreed terms, and that contributor signs an agreement before the work starts. A request with no agreement lapses after 7 days, and no account can accept its own contribution. The version number is part of the signed bytes, so a receipt can't move from one path to the other without changing its digest. The contract also lists what becomes visible on Stellar, in this repository and on vespi.xyz at each step. It was frozen after seven independent readings and is not implemented yet. [Agreement contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONTRIBUTIONS_CONNECT_V1.md).
- **The API and MCP contract.** A read-only API for needs published in Discover and for references to published receipts, limited to 120 requests per minute per IP. A local MCP server, `vespi-connect`, with three tools: find public needs, get a public receipt reference, and run the verifier on an evidence package on your own machine. Each tool has a JSON schema and a test that checks it. Frozen at revision 5.1; the API and the server are not built yet. [API and MCP contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONNECT_API_V1.md) · [MCP tool schemas](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/mcp/vespi-connect/CONTRACT.md).

### Changed

- **The app is called Vespi.** Contributions and Connect remain the names of our two Instawards. The home page now starts with finding help, and the guide moved to [vespi.xyz/guide](https://vespi.xyz/guide) ([Spanish](https://vespi.xyz/guide/es)). It has six steps: post a need, I'm interested, request, contribute, accept and receipt. Old `/contributions` links redirect there.
- **One frame for every screen.** All of the app's screens share one frame, over a new illustration of an apiary by day and by night. Home shows one main action, and "Start something new" opens the four ways in. When you're signed out, the entry screen now talks about finding help as well as recording it.
- **Invite someone opens where you are.** When a request of yours has no contributor yet, Invite someone used to take you to the contribution's page. It now opens a sheet over Home or To do that shows your request and two ways to continue. With Send link, anyone who has the link can send the first delivery. With Choose someone on Vespi, only the account you choose can use the invitation. In both cases only you can accept the delivery.
- **Home shows where a contribution stands.** Under your main pending contribution, Home lists its four steps: Request, Contribute, Accept and Receipt. Finished steps are checked and the next one is marked, and a step counts as finished only after its signature is confirmed. The steps describe that one contribution. They don't count your contributions or compare you with anyone.
- **The receipt image.** Create receipt image now saves the same card you see in the gallery. The profile image from the first Instaward, which showed how many steps and deliveries you had signed, is gone. Download card replaces it and shows no counts.
- **Back closes a sheet.** With a sheet open, your phone's or browser's Back button closes the sheet and leaves you on the same screen.

### Fixed

- A notice now moves out of the way when it would cover the main action on a phone. The request field draws one focus outline instead of two. My contributions keeps the pages it already loaded when a later page fails to load. The signing progress screen shows the LOBSTR signing instruction again.
- A long name now stays inside the profile card. The browser tab's title follows the language of the page. Signed out, My profile is titled My profile, where it used to say My contributions. The public guide says "when it expires", as the app does.

### Week 1 commitments

Our application set these goals for Week 1. A row is complete when its evidence is public.

| Commitment | Status | Public evidence |
| --- | --- | --- |
| Profiles | Complete. Live in the app | [Your profile](https://vespi.xyz/app/perfil) |
| Needs: post, edit, close | Complete. Live; needs are posted on testnet for now | [Post a need](https://vespi.xyz/app/publicar) |
| Search | Complete. Live, for needs and people | [Discover](https://vespi.xyz/app/descubrir) |
| Links to existing project or service pages | Complete. Live: a need links to its source page, and a profile to its projects | [Post a need](https://vespi.xyz/app/publicar) |
| Permission rules and privacy tests | Complete. The rules run in the live app, and the results of their 32 tests are public since December 18 | [Test results](https://github.com/andresanemic/vespi/releases/download/connect-2026-week-1/connect-week-1-privacy-tests.txt) · [The app](https://vespi.xyz/app) |
| Named request, agreement and canonical public terms | Complete. Specified and frozen; not implemented | [Agreement contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONTRIBUTIONS_CONNECT_V1.md) |
| Verifier compatibility | Complete as a specification. Version 1 and version 2 packages are read by their own rules; the verifier code comes in Week 2 | [Package version 2](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONTRIBUTIONS_CONNECT_V1.md#package-version-2) |
| Versioned interface contract for the API and the local MCP | Complete. Frozen at revision 5.1; not implemented | [API and MCP contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONNECT_API_V1.md) · [MCP tool schemas](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/mcp/vespi-connect/CONTRACT.md) |

The privacy and permission tests were the last open row. They passed in CI on December 15, on the version of the app that is live, and we published their results on December 18. SHA-256 of the results file: `c2da9a1ef6b964392c294380a3d149d85922649db02f4f10e5e5335f5bd367e5`.

### Progress vs. our first Instaward

| Area | End of Instaward 1 | Connect Week 1 |
| --- | --- | --- |
| Finding help | You had to know who to ask | Needs you can post and search in the live app, on testnet |
| People | A display name and confirmed contributions | A profile card with skills, languages, availability and links. What you write stays private until you publish it, and you can download the card as an image |
| Agreement | Three signed steps: request, contribution and acceptance | A step signed before the work starts, specified and frozen, not built |
| Interfaces | No public API or MCP | A frozen contract for both, not built |

### What we learned

Before release, we asked an AI agent that had never seen the app to complete a set of tasks on a test server, without help. Two minutes in, it concluded that Vespi was for recording favors between two people, because our entry screen and our guide only talked about the first Instaward. That is why the app is now called just Vespi, the signed-out entry talks about finding help, and the guide starts with posting a need. It was an automated walkthrough, not a test with people.

A separate review of the code, by an agent that had not written it, found that My needs and the screen for editing a need kept asking the server for the same data while they sat open. Nothing changed on screen, so our screen tests passed with the defect in place. We fixed it before release and added a test that counts the requests.

The December 14 update came from using the live app ourselves. Andrés opened his own profile and his username, one long word, ran past the edge of the card. He also pressed Invite someone, landed on another page, and asked whether that was the right place to send him. Our tests had not tried a name like his. They now include it, and Invite someone opens over the screen you were on.

### Limits

- No Connect agreement was signed on any network this week. Choosing a person and signing an agreement start in Week 2.
- Needs are posted on testnet for now. Profile photos can be uploaded only on testnet; on mainnet your image is a bee or your initial.
- The app's source code and its tests are in a private repository. The public evidence for the app is the live app and the published results of its privacy and permission tests. Those results come from our own CI, and nobody outside the team can rerun them.
- The two contracts describe what we will build. The version 2 verifier, the API and the MCP server don't exist yet. Nothing built on the agreement contract signs on mainnet until a testnet check of time bounds on fee-bump anchors passes, as the contract's [gate before production](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONTRIBUTIONS_CONNECT_V1.md#gate-before-production) requires.
- No one outside the team has completed a Connect walkthrough yet. Our application plans it for Week 4.

### Next

As our application plans for Week 2: choosing a person and writing the terms, both people signing the agreement on Stellar testnet, duplicate prevention, the extended verifier, the read-only API, and the MCP tools built against this week's contracts.

### Links

[Tagged release](https://github.com/andresanemic/vespi/releases/tag/connect-2026-week-1) · [Agreement contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONTRIBUTIONS_CONNECT_V1.md) · [API and MCP contract](https://github.com/andresanemic/vespi/blob/connect-2026-week-1/docs/CONNECT_API_V1.md) · [Live app](https://vespi.xyz/app) · [Guide](https://vespi.xyz/guide)

- Video: [Week 1 video, posted natively on X](https://x.com/andresanemic/status/2134023499605754220)
- X post: [https://x.com/andresanemic/status/2134023499605754220](https://x.com/andresanemic/status/2134023499605754220)

## Instawards Chile · Week 4

Evidence checked through December 4, 2026.

In [Week 3](https://github.com/andresanemic/vespi/releases/tag/instawards-2026-week-3), someone outside the Vespi team checked a receipt we signed ourselves. In Week 4, three outside pairs used Vespi to record their own contributions on Stellar mainnet. Each completed the same three steps: request, delivery and acceptance. Trying the flow with other people also showed us where the app was making it hard to know what to do next.

### Added

- **Receipts from the external pilot.** Each pair produced a public result page and exported receipts. The requester signed the request and acceptance; the contributor signed the delivery. [Three completed chains](https://github.com/andresanemic/vespi/tree/instawards-2026-week-4/contributions/receipts/mainnet) · [Exports and verifier results](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/verifier/PILOT_RESULTS.md).
- **A mainnet signature with an existing wallet.** Andrés used Varial to [sign a request on mainnet](https://vespi.xyz/app?receipt=6579dbc183132060bba13292f2d15603766e8ab0f56107113e7bd88f741ad0c5&network=mainnet). This followed last week’s Testnet trial and did not count as an external pilot case.
- **Feedback from an outside evaluator.** Karen Giannetto, who is not on the Vespi team, reviewed two completed receipts and described when they would use them: “I would use it for help requests and to keep a record of the small contributions people in the tech community make to one another. That help is often forgotten, and it is good that it gets recorded and acknowledged by both sides.” (translated from Spanish). [Published assessment](https://docs.google.com/document/d/1wLvntvlbVzt2ky2jEa3zExHl3m518x8S2eIzFusjRmM/edit).

### Changed

- **The screen follows whoever signs next.** The contributor reviews and signs the delivery; the requester reviews what they received and signs the acceptance. On mainnet, the request can start before the contributor is known, but only the invited account can sign the first delivery, and only the requester can accept. Sharing a signed delivery for review keeps it in the same chain. [Flow and role changes](https://github.com/andresanemic/vespi/tree/instawards-2026-week-4/contributions/src/app/app).
- **Account setup and signing feedback.** The entry screen now explains that creating a Passkey creates a Vespi account. During a signature, the app shows whether it is preparing the request, waiting for confirmation or sending it to Stellar. [Signing and onboarding changes](https://github.com/andresanemic/vespi/tree/instawards-2026-week-4/contributions/src/app/app).
- **A more stable request form.** Details stay beside the editor on desktop and open below it on mobile. “Review request” opens the review without publishing or signing. [Composer changes](https://github.com/andresanemic/vespi/tree/instawards-2026-week-4/contributions/src/app/app/pedir).

### Fixed

- Direct links such as [Ask for help](https://vespi.xyz/app/pedir?lang=es&accion=pedir) no longer open the old sign-in screen. Opening sign-in help no longer moves the primary actions. Switching sections no longer flashes the previous content. Text fields no longer draw two focus outlines.
- **Text and links.** You can select and copy text throughout the app, including contributions and receipts, and paste into the editor. Existing web links still open. The read-only notice now explains why an account cannot sign without offering a signing action. [Production app](https://vespi.xyz/app) · [Source snapshot of production commit `1533dd9`](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/contributions/README.md).

### Progress vs. Week 3

| Area | Week 3 | Week 4 |
| --- | --- | --- |
| Mainnet use | A complete team reference chain | Three eligible outside pairs, nine signed steps and three exportable receipts |
| Verification | One clean-checkout result for the team chain | The pilot exports verified against Stellar; [independent reproduction](https://github.com/andresanemic/vespi/issues/3#issuecomment-7316860421) and [CI on the final tag](https://github.com/andresanemic/vespi/actions/workflows/ci.yml?query=branch%3Amaster) |
| Existing wallet | Varial signed a Testnet request locally | A Mainnet request signed by a person using their existing Varial wallet |
| Usefulness | The technical check could not assess it | [An outside evaluator’s assessment of completed receipts](https://docs.google.com/document/d/1wLvntvlbVzt2ky2jEa3zExHl3m518x8S2eIzFusjRmM/edit) |

### What we learned

A valid Stellar transaction is not necessarily the next step in the same contribution. During the field test, a link sent for review led to a new request instead of the original delivery. We had to show people whether they were starting a request or accepting what someone had already delivered. We verified all three steps against each chain, rather than counting transactions by themselves. The receipt shows what was signed; the evaluator’s assessment tells us whether that record was useful. The team reference, the separate test that included a Vespi team member, the focus group and the simulation were not counted as pilot cases.

### Final release and evidence

[Tagged release](https://github.com/andresanemic/vespi/releases/tag/instawards-2026-week-4) · [English README](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/contributions/README.md) · [Spanish quick start](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/contributions/guia-rapida-es.md) · [Acceptance report](https://github.com/andresanemic/vespi/blob/instawards-2026-week-4/docs/INSTAWARDS_ACCEPTANCE_REPORT.md).

## Instawards Chile · Week 3

November 30–December 1, 2026 · Evidence checked through December 1

Last week, Andrés Peña and Francisco Toro recorded a three-step contribution on Stellar mainnet. This week we published the files and a verifier so someone else can check that record against Stellar. Juan Carlos did so from a clean checkout and posted his result. The check establishes what was signed and recorded; it cannot decide whether the contribution was useful.

### Added

- **Independent verification.** After installing dependencies, one command checks the published receipt package against Stellar Horizon: signatures and roles, receipt hashes and chain order, transaction status and memos, repeated transactions, and sponsor rules. A clean checkout of tag `verifier-2026-11-30` returned `VERIFIED` for the team's Week 2 REQUEST → CONTRIBUTE → ACCEPT chain. [Instructions and source](https://github.com/andresanemic/vespi/tree/verifier-2026-11-30/verifier) · [mainnet result page](https://vespi.xyz/app/cadena/994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886?network=mainnet).
- **Failure tests.** The sprint's first 18 adverse cases produced 17 rejections and one `UNAVAILABLE` when Horizon could not answer. The [published results](https://github.com/andresanemic/vespi/blob/verifier-2026-11-30/verifier/RESULTS.md) also list further tests. Checking only the local package returns `CHECKED OFFLINE`, never an online `VERIFIED`.
- **Three-system CI.** Node 24 checks passed on Linux, macOS and Windows. The [post-merge run on master](https://github.com/andresanemic/vespi/actions/runs/46429098338) also checked the reference package against Horizon.

### Fixed

- The public profile link has an accessible name. The voice filter no longer joins words when removing unsupported characters. Both CodeQL alerts were marked fixed on master in the [post-merge scan](https://github.com/andresanemic/vespi/actions/runs/46429097762).

### Independent reproduction

Juan Carlos, who is outside Vespi's development team and Tellus, followed the public instructions on Windows 10. He reported his checkout tag, Node 22.18.0, `VERIFIED` output, a rejected altered receipt, and his test results in [issue #3](https://github.com/andresanemic/vespi/issues/3#issuecomment-7316860421). His run took 3 minutes 20 seconds. Node 22 differed from our documented Node 24 environment, so his report records that limitation. This reproduction brings forward one Week 4 acceptance criterion; it is not an assessment of the contribution's usefulness.

### Existing-wallet test

Andrés used Varial in an isolated local build to activate his account and sign a REQUEST on Stellar testnet. [Activation](https://horizon-testnet.stellar.org/transactions/13fd7773dd9fb9a03740aad5658b4d29cd4cafe1bd34ae8e3634bf06274e2518) and [REQUEST](https://horizon-testnet.stellar.org/transactions/89f23a229e0a9ce2e97d0ab117bb7d22fcd9ca8bb4d4c0a70f7a69276bda8120) were confirmed; the request memo matches its receipt digest. This is one testnet step, not a complete pilot chain. Production wallet integration is tracked separately under Week 4.

### Progress vs Week 2

| Area | Week 2 | Week 3 evidence |
| --- | --- | --- |
| Mainnet record | The team's signed reference chain and public receipts | The same chain returned `VERIFIED` from a clean checkout |
| Independent check | Exported package and result page | Public verifier, instructions and Juan Carlos's issue report |
| Bad evidence | No published adverse-case ledger | 17 rejections and one `UNAVAILABLE`, with offline checks labelled separately |
| Existing wallet | Feasibility work on testnet | Varial activated an account and signed a testnet REQUEST locally |

### Blockers and lessons

- The verifier can confirm agreement between signed receipts, the published package and Stellar. It cannot confirm a person's identity, the truth of a statement or whether the help mattered. That last judgment remains with people.
- The Vercel preview built, but its sponsored testnet activation lacked the required configuration. The isolated local build let us test an actual wallet signature on testnet; it did not establish production behavior.

### Next

Week 4's pilot asks three distinct organizer–contributor pairs from the Stellar community to complete the flow on mainnet, an outside organizer to assess a finished receipt's usefulness, and a final tagged release and acceptance report. None is counted as completed here. Andrés and Juan Carlos also completed a separate real mainnet chain; because Andrés is on the team, it does not automatically count among the three external pairs.

### Links

- Video: [Week 3 video, posted natively on X](https://x.com/andresanemic/status/2127852284453241113)
- X post: [https://x.com/andresanemic/status/2127852284453241113](https://x.com/andresanemic/status/2127852284453241113)

## Instawards Chile · Week 2

November 23–25, 2026

Andrés Peña and Francisco Toro completed the team reference chain on Stellar mainnet: Andrés requested a contribution, Francisco delivered it and Andrés accepted it, each signing from their own account. People can now record help they gave or received, and the record becomes public only after both of them sign it.

### Added

- Stellar mainnet for the three-step flow (request, contribution, acceptance), limited to accounts we enable during the sprint. Each network keeps its own storage, keys and sponsor limits.
- One way to record a contribution: “I helped someone” or “Someone helped me”. The text and the two names appear on both profiles after both people sign. Vespi serves the text and both signatures; Stellar holds the fingerprint. Older records stay private.
- Voice notes of up to two minutes that draft a record for the person to review and edit before signing. Open to everyone with a published name on testnet, with a daily limit; on mainnet, to enabled accounts. It builds on Voice Ready, shared by Martín Pefaur.
- A shareable result page for each chain, and an exporter that checks every receipt and transaction before writing the public evidence package.
- An attendance page for the November 25 focus group on testnet: people who were there can sign that they attended.

### Changed

- One passkey sign-in on testnet lasts up to twelve hours. On mainnet the app asks for the passkey when signing, except within two minutes of its last use.
- A shorter composer: what happened, with whom, review, sign.

### Fixed

- Sign-out sends its request right away and cannot end a newer session.
- The full text that will become public, including links, is shown before signing.

### Team reference chain on mainnet

- Request: “Francisco, te pido que conduzcas conmigo el focus group "Aportar en Stellar" del 25 de noviembre y prepares una síntesis de lo conversado, sin nombres de participantes.” Signed November 24 from `GDQM65PI4KNF77PBPQAWY77CPHD67O5KJ235BMKZR4FZ33SETRCVFYXY`. [Transaction](https://stellar.expert/explorer/public/tx/9ab8eb6aa543876fee3c98ff0ccfbfb0573facee60e4003fd07fd0658bfb3638)
- Contribution: “Hola, ya se hizo el focus, ya procesamos los audios, ya hicimos la síntesis de los contenidos y estamos trabajando en la extracción de información crítica para mejorar nuestro proyecto.” Signed November 25 from `GC3657FJKWW4F25CHSLALHQVGZGFPXRVQCM57YA5IB254DA652PX7VAI`. [Transaction](https://stellar.expert/explorer/public/tx/1445ac09388e0cf6c5998e03f78ca61735e2fe903630ce2294bf40cd1757264b)
- Acceptance: “Acepto este aporte.” Signed November 25 by Andrés. [Transaction](https://stellar.expert/explorer/public/tx/9625a477e8bbfd4c2a7d60bbc70754b11a342a80dbec793c569bfc42b6f1669c)
- [Result page](https://vespi.xyz/app/cadena/994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886?network=mainnet) · Evidence package: [`contributions/receipts/mainnet`](contributions/receipts/mainnet/994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886)

We ran the full flow on testnet first, marked as a rehearsal. [Result page](https://vespi.xyz/app/cadena/c4ec25e012d738f21ef1aeff923fd48999c373278cfbc79c316b432267208d22) · [Request](https://stellar.expert/explorer/testnet/tx/676540930f7df90aca6018379733d8b137fe2276b9a76e31794ea2e20be967f2) · [Contribution](https://stellar.expert/explorer/testnet/tx/9a36bba6ac54b18a977b8f1f4a9380adca57860e576d769743f74afc97d2a7c1) · [Acceptance](https://stellar.expert/explorer/testnet/tx/82ae098bce99dd12222c2bf4eb07dbcc44fd86c7a1d30d76ebcada9069a17565)

### Use cases on testnet

These are real uses of the app. They do not count toward the three mainnet pilot pairs planned for Week 4.

- Martín Pefaur and Andrés Peña both signed a public record of Martín’s contribution of the Voice Ready code, which the record calls VoiceNote. [Record](https://vespi.xyz/app/aporte/21d481cecbb54c8a97fc7536b1e5ae1c)
- November 25 focus group: by November 26, three people had signed that they attended, each from their own account. One of them was Francisco, who ran it with Andrés. [1](https://stellar.expert/explorer/testnet/tx/de33ad766110ab858eb16f1549ea73d0a7c969f9f1288d03c5179d633c57f7e2) · [2](https://stellar.expert/explorer/testnet/tx/481640acf36f8dfb6548d083953e4a6cbaf2c617592538ebbe216d144fac366d) · [3](https://stellar.expert/explorer/testnet/tx/32287e618ee9241e8c1d2a0ee85466702f9c7fe88c4862b5884ded7cdb28f6e3) Signing closed on November 26 at 20:00 Chile time.

### Progress vs previous week

| Area | Week 1 | Week 2 |
| --- | --- | --- |
| Network | Testnet | Testnet, and mainnet for enabled accounts |
| Team chain | Planned | Request, contribution and acceptance on mainnet |
| Recording | Encounters and contributions as separate options | One record that both people sign before it becomes public |
| Input | Typing | Typing or a voice note, reviewed before signing |

### Evidence

The [published source](contributions/) passed all 398 Contributions tests and a production build with Node.js 26.13.0. We checked the mainnet evidence package against Horizon.

### Blockers and lessons

- We kept trying to make the app simpler. We had several ways to record almost the same thing. People think “I helped” or “someone helped me”, so we merged them.
- Asking for a passkey at every step was tiring. On testnet, one sign-in now covers the session; on mainnet the app asks again after two minutes.
- Mainnet and testnet share the same code, so we had to make sure nothing crosses between them. Each network has its own storage, keys and limits, and the server refuses mainnet if its settings are missing or reuse testnet’s storage.
- Our review before release found that a person could sign a title or a link destination that the screen did not show. We fixed it before publishing: the full public text is visible and the server rejects anything else.
- At the focus group we heard two first lessons: the first hurdle is knowing who to ask for help, and recording some favors can make them feel like debts. We'll share the results next week.

### Next week

- The independent verifier: one command that checks the team reference chain from a clean checkout.
- At least ten invalid scenarios it must reject, with sponsor-policy checks, and CI on Linux, macOS and Windows.
- A public GitHub issue with the steps, so someone outside the team can try to reproduce it.
- Stellar Wallets Kit, so people who already have a wallet can sign with it. This week we tested that it is viable on testnet.
- What we learned at the focus group, without participants’ names.
- We will also invite people to form the three organizer–contributor pairs for the Week 4 mainnet pilot.

### Links

- Video: [Week 2 video, posted natively on X](https://x.com/andresanemic/status/2126373624382976401)
- X post: [https://x.com/andresanemic/status/2126373624382976401](https://x.com/andresanemic/status/2126373624382976401)
- Focus group: https://luma.com/mt0nzpct

## Instawards Chile · Week 1

November 16–20, 2026 · updated November 21 with the results of the November 19 talk

Vespi Contributions is live on Stellar testnet. Two people can record a meeting or collaboration, confirm what each person contributed, and share a receipt. We tested this across a desktop browser and an Android phone. At the Tellus talk on November 19, the speaker signed the talk as a contribution and six people signed that they attended, each from their own account.

### Added

- A bilingual web app with passkey accounts, a list of recent encounters, and drafts you can resume.
- Records for one-way and mutual contributions, with invitations for people who already have an account and people who need to create one.
- Photo evidence, signed receipts, and public receipt verification. Stellar records the receipt digest. Images are stored separately.
- A page for Yerko Pincheira Sánchez’s talk at Tellus, with slides and a flow for multiple attendees to attest after the speaker signs.
- A bilingual Tellus feedback survey. Survey answers are stored separately from the testnet commitment.

### Changed

- The primary flow starts with what already happened: a meeting, a talk, or help someone gave. The encounter shows who is expected to act next.
- Public release evidence and instructions are collected in the submission repository.

### Fixed

- Tightened the iPhone date field and horizontal layout, and added breathing room between the mobile home sections.
- Kept the app, talk and survey in the same visual system, with theme and language controls.

### At the Tellus talk · November 19

This was a real use of the app on Stellar testnet. It does not count toward the three mainnet pilot pairs planned for Week 4.

- The talk was recorded in three steps, each signed by its own author: the organizer requested it, the speaker delivered it, and the organizer accepted it. [Request](https://stellar.expert/explorer/testnet/tx/d092e5755f56d85b0721e2db5a95193c6e229cd83bd18bd50ed7333aa641c778) · [Contribution](https://stellar.expert/explorer/testnet/tx/2d6787e9334e042f1664cdf5e8312992132a41408e512ed262a18b0dd0e9b3a7) · [Acceptance](https://stellar.expert/explorer/testnet/tx/df49f10ad3ba9beac6c20a01a318f853f791a571ac126c68942d880ec9b43b81)
- Six people signed an attendance attestation linked to the speaker’s contribution, from six different accounts. [1](https://stellar.expert/explorer/testnet/tx/51e99b62fad19a7630434e5b591ca0bbaf1f799aed759adedc1aa738319e55ee) · [2](https://stellar.expert/explorer/testnet/tx/ac7d0e3e84ed6bd8630bacc6b13c87369a2dba330f40b996605d1e1a638d9817) · [3](https://stellar.expert/explorer/testnet/tx/4952bc98c25543acd5a7ee6e8e74a8d268ac098c4edb7682ecb61c5e9403ecb3) · [4](https://stellar.expert/explorer/testnet/tx/04c88b31f787db8b659314a56bbd4305e3bfbd6ea2cb336a62f14681540c33e7) · [5](https://stellar.expert/explorer/testnet/tx/7418522a8f7e2d1923ce896d44d20483dbc2ba129d77dd3dd7551b23a63020b4) · [6](https://stellar.expert/explorer/testnet/tx/e75424b72dc0176bb914e46f5a3e7852c1e18e61ea9e8e218ec15203b91f7ca0)
- In total, eight accounts signed nine records on the day.

### Progress vs previous week

| Area | Starting point | Week 1 |
| --- | --- | --- |
| Participants | Single-payer sandbox and simulated roles | Two signing accounts in a desktop-to-Android trial, and eight accounts at the Tellus talk |
| Onboarding | Test fixtures | Passkeys and sponsored testnet accounts |
| Receipts | Sandbox artifacts | Shareable receipt pages and testnet transactions |
| Event | Planned trial | Request, contribution and acceptance for one talk, plus six attendance attestations |

### Evidence

The published source passed all 156 Contributions tests and a production build with Node.js 26.13.0.

- [Live app](https://vespi.xyz/app)
- [Example mutual contribution on testnet](https://vespi.xyz/app?mutual=abf70f4d3339cb1276222e721e83a0516fecdb0f164c9f63846a5789902eed49&return=ab919ba6d40f6deda88180022ed0a394c04a6089bad8830ffa0eadba29a229f9)
- [Receipt signed on iPhone](https://vespi.xyz/app?receipt=92c08f2b27d4f78b5db522b4aec1aafd8da5a845ffbfc2873043e19dc5392e5f)
- [Tellus talk page](https://vespi.xyz/app/evento/yerko)
- [Synthetic survey commitment on Stellar testnet](https://stellar.expert/explorer/testnet/tx/54813dd8f863f49dbf2a02794c5bd069d55328189d7d97e86e6d493ac2c85b12)

### Blockers and lessons

- Showing who needs to confirm next made it easier to resume a record.
- Only the talk we set up in advance could collect attestations from several people. The Chilean Instawards projects that presented the same day had no way to let more than one person sign for their presentation.
- Writing down what you did is slow. At an event, people would rather say it than type it.

### Next week

Andrés and Francisco record a contribution between them on Stellar mainnet, each with a separate account, and publish its receipts and a shareable result page.

We also plan to add voice input, based on [Voice Ready](https://github.com/mpefaur/voice-ready), shared with us by its author. A person records a voice note of up to 30 seconds, AI drafts the record, and the person reviews and edits the draft before signing.

### Links

- Video: [Week 1 video, posted natively on X](https://x.com/andresanemic/status/2124207336428327045)
- X post: [https://x.com/andresanemic/status/2124207336428327045](https://x.com/andresanemic/status/2124207336428327045)
- Research essay: [The value of decentralized micro relationships](./docs/research/the-value-of-decentralized-micro-relationships.md), by Francisco Toro and Andrés Peña

Earlier kernel releases (v0.0.1 to v0.1.8) are in [docs/KERNEL_CHANGELOG.md](./docs/KERNEL_CHANGELOG.md).
