# GitHub Actions Linter

![GitHub Actions linter logo](logo.svg)

This linter checks the GitHub Actions workflows, `action.yml` files, Dependabot configs and pre-commit configs of a [Vite+](https://viteplus.dev) repository, reimplementing the checks of [actionlint](https://github.com/rhysd/actionlint) and the security audits of [zizmor](https://docs.zizmor.sh) in TypeScript on top of a Rust parser. Its settings live in one key of `vite.config.ts`, and rules of your own can be written in TypeScript or Rust next to the official ones.

The packages are published to npm under the `@r_masseater` scope. Each package has a README in its own directory under [`libs/`](libs).

## License

[AGPL-3.0](LICENSE) for the repository. Each package carries its own `LICENSE`.
