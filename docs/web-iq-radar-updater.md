# Updating the Microsoft IQ radar with Web IQ

The updater uses [Web IQ Web Search](https://learn.microsoft.com/en-us/web-iq/reference/web-search)
to gather evidence for any of the four peer IQ sectors. Search is not a source of
verified route status: results may be incomplete, stale, or about a different
route. A person must check the cited pages and their exact route, status, scope,
and caveats. Omit unverified routes; do not infer availability from a related
product, another integration, or a search result alone.

## Prerequisites

Use Node.js 18 or later and a Web IQ resource with permission for Web Search.
Obtain an API key through [Web IQ profile management](https://learn.microsoft.com/en-us/web-iq/get-started/authentication)
and supply it in `WEBIQ_API_KEY` from your environment or secret manager. Never
commit the key. Calls use Microsoft's documented global REST endpoint; account
access and charges depend on your Web IQ setup.

## Gather, review, and propose

1. Search for a specific route and save its evidence to a new file outside source
   control:

   ```sh
   node scripts/web-iq-radar.js search 'Microsoft Work IQ MCP' /tmp/iq-evidence.json
   ```

   Search saves the query and returned `webResults`, including passages and source
   URLs. Review the original sources; Web IQ passages are not a substitute for
   checking the named integration. Existing output files are never overwritten.

2. Create a separate JSON array of **reviewed** route objects, using the existing
   five fields (`name`, `ring`, `quadrant`, `isNew`, `description`). Use the
   exact existing name and quadrant to update that route, or a new name to add
   one. Use the existing rings and four sectors. Every description must contain
   the existing Route, Status, Prerequisites and caveats, and Sources sections;
   each source link must be an official Microsoft URL returned by that search.
   The updater checks these structural requirements, not whether the source
   actually supports the statement. Check each claim manually. A rename is an
   addition, not a deletion; removing or renaming an existing route requires
   deliberate manual review.

3. Generate a new candidate:

   ```sh
   node scripts/web-iq-radar.js propose src/microsoft-iq-radar.json /tmp/iq-evidence.json /tmp/reviewed-updates.json /tmp/iq-candidate.json
   ```

   The command preserves all existing routes except explicitly reviewed updates
   with the same name and quadrant. It refuses to overwrite either the dataset
   or an existing candidate. Review the candidate against the **current** dataset
   and confirm no concurrent changes are lost before deliberately replacing it.
   Run the radar dataset tests after applying it. For another search, use a new
   evidence file and review a new batch of updates.

The updater's focused tests run with `node --test spec/web-iq-radar-updater.test.js`.
For API-key setup and access restrictions, see the [authentication guide](https://learn.microsoft.com/en-us/web-iq/get-started/authentication);
the [MCP](https://learn.microsoft.com/en-us/web-iq/integrations/mcp) and
[SDK](https://learn.microsoft.com/en-us/web-iq/integrations/sdk) integrations
are alternatives but are not needed by this updater.

## Monthly review job

`k8s/monthly-radar-review.yaml` defines a **suspended** CronJob for 09:00 UTC
on the first day of each month. The job searches all four IQ areas, asks a
configured Azure OpenAI/Foundry v1 chat-completions model for proposed JSON,
checks the proposal with the existing schema and official-source checks, and
opens a GitHub pull request. Search passages and model output are untrusted:
the checks do not verify factual accuracy, and the pull request must be reviewed
against the cited original sources before merging. If there are no updates,
the job creates no pull request.

Before enabling it:

1. Commit and merge the curated `src/microsoft-iq-radar.json` into the repository's
   default branch. The job reads the current default-branch version, not the
   running container's bundled copy.
2. Build and push the separate review image, then pin its image tag in
   `k8s/monthly-radar-review.yaml`:

   ```sh
   az acr build --registry "$ACR_NAME" --file Dockerfile.review --image "iq-radar-review:$IMAGE_TAG" .
   ```

3. Provision a supported Azure OpenAI or Foundry resource and a model deployment
   supporting JSON-object chat completions. Set up a Web IQ Web Search resource,
   and a repository-scoped GitHub credential with contents and pull requests
   write permissions. Store these in the `radar` namespace Secret
   `iq-radar-review`, using keys `webiq-api-key`, `azure-openai-endpoint`
   (resource HTTPS origin), `azure-openai-deployment`, `azure-openai-api-key`,
   and `github-token`. Use your organization's secret manager; do not commit
   credentials or place their values in shell history.
4. Apply the manifest, run a manual Job and review its logs and proposed PR.
   Once verified, set `suspend: false` in the manifest and apply it again.
   The job uses a deterministic monthly branch; if a run created a branch but
   failed later, inspect and resolve that branch before retrying.

Merging a PR does not deploy the site: the dataset is bundled into the image,
so build and roll out a new app image after review. The current AWS-specific
CircleCI workflow does not provide an AKS deployment pipeline.
