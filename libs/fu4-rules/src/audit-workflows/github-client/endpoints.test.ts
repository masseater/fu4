import { differs, oracleProperty, pass } from "@tanstack/oracles";
import type { Observation } from "@tanstack/oracles";
import { String as Str } from "effect";
import { boolean, constantFrom, record } from "fast-check";

import { endpointsOf } from "./endpoints.ts";

/** @hime5 fu4-rules.test.endpoints.runs */
const RUNS = 100;

/** @hime5 fu4-rules.test.endpoints.one */
const ONE = 1;

/** @hime5 fu4-rules.test.endpoints.fixed-seeds */
const FIXED_SEEDS: readonly number[] = [ONE];

/** @hime5 fu4-rules.test.endpoints.endpoints */
const ENDPOINTS = "endpoints";

/** @hime5 fu4-rules.test.endpoints.host */
interface Host {
  readonly kind: "github.com" | "tenant" | "server";
  readonly name: string;
  readonly capital: boolean;
}

const hostnameOf = ({ kind, name, capital }: Host): string => {
  const hosts: Readonly<Record<Host["kind"], string>> = {
    "github.com": "github.com",
    tenant: `${name}.ghe.com`,
    server: `${name}.example.com`,
  };
  if (capital) {
    return Str.capitalize(hosts[kind]);
  }
  return hosts[kind];
};

oracleProperty<Host, readonly Observation[]>({
  id: "fu4-rules.github-client.endpoints",
  owns: ["src/audit-workflows/github-client/endpoints.ts#endpointsOf"],
  law: {
    statement:
      "The REST API of github.com and of a tenant on ghe.com is on the api subdomain of the host, whatever the case of the host. The REST API of any other host is under /api/v3 of the host. The web pages are on the host itself.",
    authority: "https://docs.github.com/en/enterprise-server/rest/using-the-rest-api",
    limits: "Hosts without a port.",
  },
  histories: {
    arbitrary: record({
      kind: constantFrom<Host["kind"][]>("github.com", "tenant", "server"),
      name: constantFrom("something", "octo-corp", "ghe.com"),
      capital: boolean(),
    }),
    runs: RUNS,
    fixedSeeds: FIXED_SEEDS,
  },
  model: (host) => {
    const hostname = hostnameOf(host);
    const web = `https://${hostname}`;
    if (host.kind === "server") {
      return [{ checkpoint: ENDPOINTS, value: { api: `${web}/api/v3`, web } }];
    }
    return [{ checkpoint: ENDPOINTS, value: { api: `https://api.${hostname}`, web } }];
  },
  driver: (host, observe) => {
    observe(ENDPOINTS, { ...endpointsOf(hostnameOf(host)) });
  },
  check: (_host, observations, expected) =>
    differs(ENDPOINTS, "api by host", observations, expected) ?? pass,
});
