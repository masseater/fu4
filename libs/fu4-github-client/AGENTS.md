# @r_masseater/fu4-github-client

This workspace is the only one that talks to the network while fu4 lints. A `uses` pinned to a commit is compared with the definition at that commit, which `src/pinned` fetches once and keeps for the user.

Advisories come from OSV instead of the GitHub API, which refuses some sessions. OSV finds an action only by the exact case of its name.
