import { Record as Rec } from "effect";

import {
  TOGGLE,
  BOOLEAN,
  FREE,
  all,
  any,
  configurable,
  field,
  fixed,
  lessThan,
} from "#/rules/coordinates/index.ts";
import type { Coordinate } from "#/rules/coordinates/index.ts";
import { NODE_PACKAGE_MANAGER } from "#/rules/step-commands/index.ts";

/** @hime5 fu4-zizmor-audits.cache-poisoning.node-cache */
const NODE_CACHE = any(
  field(TOGGLE.optIn)("cache")({ type: "exact", items: Rec.values(NODE_PACKAGE_MANAGER) })(false),
  field(TOGGLE.optIn)("package-manager-cache")(BOOLEAN)(true),
);

/** @hime5 fu4-zizmor-audits.cache-poisoning.uv-legacy */
const UV_LEGACY = all(lessThan("v10"), field(TOGGLE.optIn)("enable-cache")(BOOLEAN)(true));

/** @hime5 fu4-zizmor-audits.cache-poisoning.uv-cache */
const UV_CACHE = any(
  field(TOGGLE.optIn)("enable-cache")({ type: "exact", items: ["true"] })(false),
  UV_LEGACY,
);

/** @hime5 fu4-zizmor-audits.cache-poisoning.buildx-cache */
const BUILDX_CACHE = all(
  field(TOGGLE.optIn)("cache-binary")(BOOLEAN)(true),
  field(TOGGLE.optIn)("version")(FREE)(false),
);

/** @hime5 fu4-zizmor-audits.cache-poisoning.composer-cache */
const COMPOSER_CACHE = field(TOGGLE.optOut)("ignore-cache")({
  type: "exact",
  items: ["yes", "true", "1"],
})(true);

/** @hime5 fu4-zizmor-audits.cache-poisoning.cache-aware */
export const CACHE_AWARE: readonly Coordinate[] = [
  configurable("actions/cache")(field(TOGGLE.optOut)("lookup-only")(BOOLEAN)(true)),
  configurable("actions/setup-java")(field(TOGGLE.optIn)("cache")(FREE)(false)),
  configurable("actions/setup-go")(field(TOGGLE.optIn)("cache")(BOOLEAN)(true)),
  configurable("actions/setup-node")(NODE_CACHE),
  configurable("actions/setup-python")(field(TOGGLE.optIn)("cache")(FREE)(false)),
  configurable("actions/setup-dotnet")(field(TOGGLE.optIn)("cache")(BOOLEAN)(false)),
  configurable("astral-sh/setup-uv")(UV_CACHE),
  configurable("Swatinem/rust-cache")(field(TOGGLE.optOut)("lookup-only")(BOOLEAN)(true)),
  configurable("ruby/setup-ruby")(field(TOGGLE.optIn)("bundler-cache")(BOOLEAN)(false)),
  configurable("PyO3/maturin-action")(field(TOGGLE.optIn)("sccache")(BOOLEAN)(false)),
  configurable("mlugg/setup-zig")(field(TOGGLE.optIn)("use-cache")(BOOLEAN)(true)),
  configurable("oven-sh/setup-bun")(field(TOGGLE.optOut)("no-cache")(BOOLEAN)(true)),
  configurable("pnpm/setup")(field(TOGGLE.optIn)("cache")(BOOLEAN)(false)),
  configurable("DeterminateSystems/magic-nix-cache-action")(
    field(TOGGLE.optIn)("use-gha-cache")(BOOLEAN)(true),
  ),
  configurable("graalvm/setup-graalvm")(field(TOGGLE.optIn)("cache")(FREE)(false)),
  configurable("gradle/actions/setup-gradle")(
    field(TOGGLE.optOut)("cache-disabled")(BOOLEAN)(true),
  ),
  configurable("docker/setup-buildx-action")(BUILDX_CACHE),
  configurable("actions-rust-lang/setup-rust-toolchain")(
    field(TOGGLE.optIn)("cache")(BOOLEAN)(true),
  ),
  fixed("Mozilla-Actions/sccache-action"),
  fixed("nix-community/cache-nix-action"),
  configurable("jdx/mise-action")(field(TOGGLE.optIn)("cache")(BOOLEAN)(true)),
  configurable("ramsey/composer-install")(COMPOSER_CACHE),
  fixed("awalsh128/cache-apt-pkgs-action"),
];
