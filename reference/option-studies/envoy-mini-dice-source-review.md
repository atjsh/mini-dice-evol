**Envoy source review for the new Mini Dice monorepo**

Inspected on September 19, 2026. Clone: `envoy`. Upstream: [envoyproxy/envoy](https://github.com/envoyproxy/envoy). Revision: `4661ba87a76174f7aee16bcfce50fb9fa08ade71`, committed September 19 UTC. The checkout was inspected without modification. Native applications and tests were not built or run locally.

**Recommendation:** use Envoy as a reference for Bazel-owned native applications, generated IDE projects, contract dependencies and layered testing. Build a small Mini Dice repository around those patterns. Adopting its networking runtime is a separate decision and is not necessary to obtain these build-system benefits.

This review also checked `mini-dice-v1`. Its existing implementation is a TypeScript web/backend workspace; Swift, Kotlin, protobuf and Bazel remain proposed work for the new repository.

**What is directly useful**

| Priority | Envoy source evidence | Application to Mini Dice |
|---|---|---|
| High | Swift app BUILD (`envoy/mobile/examples/swift/hello_world/BUILD:10`) separates a `swift_library` from an `ios_application`, with declared plist, bundle identifier, minimum OS and signing selection. | Give the iOS app its own native UI target and reusable API-client library. Bazel owns compilation and app packaging. |
| High | Kotlin app BUILD (`envoy/mobile/examples/kotlin/hello_world/BUILD:11`) separates `kt_android_library` from `android_binary`, including resources and explicit dependencies. | Use the same split for Android UI, API client and application packaging. No shared UI framework is required. |
| High | Xcode project target (`envoy/mobile/BUILD:115`) uses `rules_xcodeproj` with `build_mode = "bazel"`, app/library/test schemes and device/simulator targets. | Generate the Xcode project from Bazel so developers can use the native IDE while BUILD files remain the source of build configuration. |
| High | Mobile module (`envoy/mobile/MODULE.bazel:30`) pins Android, Apple, Kotlin, Swift and Xcode-project rules; toolchain setup (`envoy/mobile/MODULE.bazel:103`) declares Android SDK/NDK inputs. Bazel itself is pinned in .bazelversion (`envoy/.bazelversion:1`), and module lockfiles are tracked. | Pin the tested compiler, SDK, code-generator and dependency combination. Keep backend compilation and deployment runtime settings consistent. |
| High | API build macro (`envoy/api/bazel/api_build_system.bzl:69`) declares a schema target and dependent language-generation targets. | Make one protobuf contract tree feed generated TypeScript, Swift and Android message libraries. Generated outputs should be dependencies of the applications that consume them. |
| High | API compatibility policy (`envoy/api/API_VERSIONING.md:14`) versions packages and protects wire format, JSON names and generated bindings. A Bazel tool target (`envoy/tools/api_proto_breaking_change_detector/BUILD:6`) runs a Buf-based comparison. | Protect older installed mobile clients when the backend and browser deploy independently. Make compatibility checking an explicit required CI check. |
| High | Swift test rule (`envoy/mobile/bazel/apple.bzl:22`), Android test rule (`envoy/mobile/bazel/envoy_mobile_android_test.bzl:25`), and local HTTP integration test (`envoy/mobile/test/swift/integration/EndToEndNetworkingTest.swift:20`) make tests part of the build graph. | Add domain tests, cross-language serialization fixtures, client integration tests and one launch/request smoke test per native app. |
| Medium | Retry policy (`envoy/mobile/library/swift/RetryPolicy.swift:64`) separates retry conditions, count, per-attempt timeout and total timeout. Request metrics (`envoy/mobile/library/swift/FinalStreamIntel.swift:7`) include DNS, connection, TLS, response timing, bytes and socket reuse. | Give all clients a consistent request policy and enough measurements to distinguish poor connectivity from server/database latency. Implement these concepts with the chosen transport. |

Envoy's native examples are UIKit and Android Views applications. They demonstrate independently native applications using a common C++ networking library; they do not demonstrate SwiftUI/Compose previews or a shared UI framework. See the Swift application (`envoy/mobile/examples/swift/hello_world/AppDelegate.swift:1`) and Android activity (`envoy/mobile/examples/kotlin/hello_world/MainActivity.kt:41`).

**Why these patterns matter to the current Mini Dice code**

1. **API definitions already drift across boundaries.** The same `UserInteractionDto` shape is declared in the browser (`mini-dice-v1/apps/web/src/libs/tdol-server/user-interaction/submit-user-interaction.ts:5`) and server controller (`mini-dice-v1/apps/server/src/user-interaction-web/user-interaction-web.controller.ts:9`). A canonical contract and generated clients would remove this duplication as Swift and Kotlin are added.
2. **Wire semantics need deliberate design.** The current user model (`mini-dice-v1/packages/shared-types/src/user/user.vo.ts:45`) represents cash as a string and cooldown time as `Date | null`. A cross-language schema must specify numeric bounds, timestamp representation and field presence. Do not replace potentially arbitrary-size cash with a fixed-width integer without proving the range. A documented decimal-string representation is a viable option.
3. **Compilation and deployment settings are inconsistent.** The server bundler (`mini-dice-v1/builders/server/src/lib/build-option.ts:20`) targets Node 19 while deployment configuration (`mini-dice-v1/apps/server/serverless.yml:16`) declares Node 18. Centralized build profiles can prevent this mismatch in the new project. This is source evidence, not verification of the currently deployed runtime.
4. **Shared packages mix concerns.** The current shared export surface (`mini-dice-v1/packages/shared-types/src/index.ts:1`) includes user data, UI messages and presentation helpers. Give contracts, client adapters, game rules and UI separate dependencies. In particular, browser/edge targets should have no dependency path to server database code.
5. **Gameplay needs reproducible tests.** Existing dice logic (`mini-dice-v1/apps/server/src/dice-toss/dice-toss.service.ts:49`) combines random outcomes, movement and stock changes. In the new domain layer, supply the clock and random outcomes as test inputs; production randomness and authoritative mutation remain server responsibilities. Test retry/idempotency behavior independently of the native HTTP engine.

**Proposed Mini Dice structure — not implemented**

Envoy is one Git repository with multiple Bazel modules. Its mobile module uses local overrides to reach the root and API modules: mobile/MODULE.bazel (`envoy/mobile/MODULE.bazel:49`). For Mini Dice, start with one root module and ordinary packages. Separate modules can be introduced if an independently released SDK later requires them.

```text
mini-dice/
  MODULE.bazel                 # Tested rule/toolchain versions
  MODULE.bazel.lock
  .bazelversion
  .bazelrc                     # Small development/CI/release profiles
  api/minidice/game/v1/        # Canonical protobuf contracts
  clients/typescript/          # Generated messages + browser/server adapters
  clients/swift/               # Generated messages + native client adapter
  clients/kotlin/              # Generated messages + native client adapter
  apps/web/                    # Browser application
  apps/ios/                    # Native Swift application
  apps/android/                # Native Kotlin application
  services/game/               # Authoritative domain logic and persistence
  services/regional/           # Regional HTTP/Lambda entry point
  edge/lambda/                 # Lambda@Edge entry point, if retained
  edge/cloudfront/             # CloudFront Function entry point
  test/contracts/              # Shared wire-format fixtures
  test/integration/            # Client/API and gameplay integration tests
  tools/                      # Only project-specific build/release helpers
  infra/                      # Infrastructure definitions and release entry points
```

The dependency direction should be:

```text
protobuf schemas -> generated language libraries -> client/server adapters
                                                 -> native and browser apps

server domain + persistence -> regional Lambda adapter -> deployable archive
edge-compatible libraries  -> edge entry points        -> separate artifacts
```

Generated code can live in Bazel outputs rather than checked-in source; `clients/` holds target declarations and handwritten adapters. Native Swift/Kotlin and TypeScript do not automatically share an executable game implementation. Share contracts, fixtures and rules data deliberately; only compatible runtimes share implementation libraries.

Bazel can own code generation, compilation, type checking, tests, packaging, IDE generation and release-tool entry points. Development servers and IDEs remain interactive programs launched/configured through those entry points. Network deployment belongs in explicit run/release operations consuming built artifacts; a cached build action must not stand in for a cloud mutation.

Use separate packages/artifacts for regional Lambda, Lambda@Edge and CloudFront Functions. They have different execution environments; the monorepo should make accidental dependency sharing visible. This proposal does not imply that Envoy already supplies their packaging or that the same Node bundle runs everywhere.

Keep macOS/Xcode jobs for Apple targets and suitable Linux jobs for Android/web/backend checks. Bazel can control the graph and configuration while Apple tooling, SDK availability and signing still need a configured host. Use a small number of profiles and standard rules first; add thin project macros only when repeated policy needs one source of truth.

**Development experience and build readiness**

| Area | Evidence in Envoy | What Mini Dice should promise initially |
|---|---|---|
| iOS IDE | Bazel-generated Xcode project, app/test schemes, documented debugger workflow: iOS development docs (`envoy/mobile/docs/root/development/debugging/ios_local.rst:21`). | Native editing, build/run and debugging through a generated project, after validating the selected toolchain. |
| Android IDE | Checked-in Bazel project configuration (`envoy/mobile/examples/kotlin/hello_world/.bazelproject:14`) and run/debug configurations. | Validate the exact Android Studio/plugin combination before treating it as a supported workflow. |
| Native hot reload | The inspected workflows describe build/run/debug. The Android launch script (`envoy/mobile/examples/kotlin/hello_world/start_app.sh:10`) rebuilds and installs an APK with `--no-incremental`. | Fast incremental rebuilds are a goal; no claim of hot reload, SwiftUI previews or Compose live editing follows from this source. |
| Browser development | Envoy's mobile examples do not provide the browser application workflow. Mini Dice already has a Vite development command (`mini-dice-v1/apps/web/package.json:5`). | Integrate the browser dev server as a Bazel-run workflow and separately validate generated-code watching and HMR. |

At the inspected commit, I verified actual successful upstream jobs on September 19 for the [iOS framework build](https://github.com/envoyproxy/envoy/actions/runs/35417513488/job/105828917994), [Android library build](https://github.com/envoyproxy/envoy/actions/runs/35417513709/job/105828914440), and [Kotlin hello-world build](https://github.com/envoyproxy/envoy/actions/runs/35417513709/job/105829667478). These confirm upstream activity for those targets, not a successful local build on this machine.

The iOS workflow (`envoy/.github/workflows/mobile-ios_build.yml:82`) has its demo-app jobs commented out. Separate Swift/Objective-C test jobs (`envoy/.github/workflows/mobile-ios_tests.yml:72`) are configured. Do not equate the passing framework job with proof that the Swift demo app currently launches.

**What to adapt rather than copy**

- **Code generation:** Envoy's main API macro produces C++, Python, Java-lite and Go outputs. Its handwritten mobile gRPC wrappers accept serialized bytes, and the documentation (`envoy/mobile/docs/root/api/grpc.rst:6`) expects a separate protobuf library. Mini Dice still needs its own tested Protobuf-ES/Swift/Android generation path, client/server API layer and HTTP transport integration. Java-lite messages usable from Kotlin are different from generated Kotlin service clients.
- **Compatibility enforcement:** borrow the policy and Buf check concept, then explicitly wire them into Mini Dice CI. Finding a checker target does not establish that every Envoy PR runs it. Keep dependency updates separate from checks; Envoy's Buf helper (`envoy/tools/api_proto_breaking_change_detector/buf_utils.py:56`) updates dependencies during initialization. Schema checks also do not prove unchanged economic behavior.
- **Build visibility:** Envoy's mobile package macro (`envoy/bazel/envoy_build_system.bzl:88`) defaults to public visibility. Mini Dice should explicitly restrict sensitive server/domain packages to their intended consumers.
- **Rule versions:** Envoy uses patched `.envoy` versions and a custom registry (`envoy/.bazelrc:30`). Copying its entire module file imports maintenance choices for a large C++ networking project. Choose a tested minimal combination for Mini Dice.
- **Remote builds:** the mobile remote-execution profile (`envoy/mobile/.bazelrc:117`) names Envoy's EngFlow infrastructure and credential helper. It is not a ready-to-use Mini Dice cache service. Start with local caching; add a cache/executor when measured build costs justify it.
- **Validation and packaging:** Envoy's mobile profile (`envoy/mobile/.bazelrc:55`) deliberately replaces PGV validation with no-ops for size. That optimization is unsuitable as a model for trusted game-input validation. Its custom JNI/AAR and Objective-C/C++ packaging solves problems Mini Dice does not currently have.
- **Documentation:** the build guide (`envoy/mobile/docs/root/start/building/building.rst:10`) still references the separate `envoy-mobile` repository and older setup. Current checked-in module/configuration files are better evidence than copying every documented command.

**Whether to ship Envoy itself**

The [main Envoy project](https://www.envoyproxy.io/docs/envoy/latest/intro/what_is_envoy) is an L7 proxy; Envoy Mobile (`envoy/mobile/README.md:3`) embeds its networking core as a client library. Neither is required for Bazel to build Mini Dice.

For the first Mini Dice implementation, retain a small transport adapter per platform and use its normal HTTP client. Adopt the useful lifecycle, timeout, retry and metrics concepts. Evaluate Envoy Mobile later only if measurements reveal connectivity or transport-policy requirements that justify shipping and maintaining its native engine. It cannot eliminate the physical round trip to the authoritative game database, replicate game state, or make a retried cash mutation safe by itself.

For dice tosses and cash changes, the proposed client contract should carry an action ID and expected state version. Retrying a timed-out command must preserve the action ID and return the previously accepted result when applicable. Client cancellation only ends waiting; it does not prove the server rolled back. This requirement applies regardless of which HTTP library is selected and is proposed behavior for the new project.

**Suggested implementation order**

1. Establish the single Bazel root and one buildable native app per platform; generate the Xcode project and validate Android IDE integration.
2. Add one real Mini Dice contract and generated TypeScript/Swift/Android consumers, with compatibility checks and a shared serialization fixture.
3. Build one complete dice-toss flow through a local API adapter. Test a successful response, timeout/retry, duplicate action, stale state and malformed input.
4. Add browser/backend development commands, distinct Lambda/edge packages and CI jobs that exercise actual consuming apps.
5. Measure build time and request latency before adding remote execution, more custom Bazel rules or an Envoy networking runtime.

The immediate reusable pieces are the app/library BUILD arrangement, generated IDE target, pinned dependency graph, contract-generation structure and test targets. The clone remains available for reference, and the Mini Dice source was not modified.
