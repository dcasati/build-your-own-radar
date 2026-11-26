# IQ Radar

IQ Radar presents documented integration routes across Work IQ, Web IQ, Fabric IQ, and Foundry IQ in a single four-sector radar. Microsoft IQ is shown as the umbrella enterprise-context platform, not as a fifth sector or a universal hub.

Each route is represented by a blip. Select a blip to inspect its status, prerequisites, caveats, and cited sources. The rings describe the maturity of the specific route:

The default IQ Radar puts **Find a connection** search and **All IQs** filters directly below a short introduction. Expand **How to read the sectors and rings** for usage guidance, platform context, and full availability definitions; a compact ring key stays beside the explorer. The rings are not adoption recommendations or quality rankings, and preview routes may also require setup.

On desktop, selecting an IQ or route smoothly zooms into its sector while the detail panel and map layout stay in place. **All IQs** animates back to the full radar; hovering highlights a sector. Reduced-motion preferences skip the zoom and fades, and rapid selections interrupt the previous zoom. On smaller screens, IQ choices lead to a readable route list and inline detail panel. Search reports when no connections match. **Copy link** copies a bookmarkable URL based on the IQ and route name, not the plotted number; **Link to this route** remains available if clipboard access is blocked. Browser Back/Forward restores route and IQ selection. Close details (or Escape within the panel) returns focus to the initiating control without waiting for animation timers. Alternate radar datasets retain their existing interactions.

| Ring           | Meaning                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| Built in       | Part of the product experience. Licensing, permissions, and settings still apply.                                  |
| Requires setup | A documented connection you or your administrator must configure or publish. Check route details for availability. |
| Preview        | Early access, including Frontier. Eligibility, setup, and limitations vary by route; this is not public GA.        |
| Coming later   | Announced, but not yet available for this route.                                                                   |

Status applies to the named route only. The shared Microsoft IQ API and business-plugin pattern is distinct from individual IQ-to-product connections. Business plugins are available through Frontier and access may require a request or eligibility.

## Run locally

Requirements: Node.js 18 or later and npm 9 or later.

```sh
npm install
npm run dev
```

Open the local address printed by webpack-dev-server. The bundled IQ Radar dataset loads by default. To load alternate data, provide a CSV or JSON URL using the form on the page.

## Validate

```sh
npm test -- --runInBand
npm run build:prod
npm run lint-prettier:check
```

## Deploy to AKS

The Dockerfile builds the static site in a Node stage and serves only the production files from an unprivileged NGINX image. The app runs with a read-only root filesystem in the `radar` namespace, whose Pod Security policy is `restricted`. AKS Application Routing's Gateway API terminates HTTPS using its managed default domain and TLS certificate; its managed proxy runs in the separate `radar-ingress` namespace under `baseline` enforcement because the proxy doesn't set a seccomp profile required by `restricted`. The Gateway accepts routes only from `radar`. The managed default-domain feature is currently in preview and is not covered by the AKS SLA. See Microsoft's [managed default domain guide](https://learn.microsoft.com/en-us/azure/aks/app-routing-default-domain). No S3 or CloudFront resources are required for this path. The existing CircleCI deployment workflow remains AWS-specific; these manifests do not replace it.

Prerequisites: Azure CLI 2.86.0 or later, `kubectl`, the `aks-preview` extension, an AKS cluster with Application Routing, the managed default domain, and the managed Gateway API implementation enabled, plus ACR push/pull permissions. Set the values below, then build and push the image using ACR Tasks:

```sh
export ACR_NAME="yourregistry"
export AKS_RESOURCE_GROUP="your-resource-group"
export AKS_CLUSTER="your-aks-cluster"
export IMAGE_TAG="$(git rev-parse --short HEAD)"

az acr build --registry "$ACR_NAME" --image "iq-radar:$IMAGE_TAG" .
export ACR_LOGIN_SERVER="$(az acr show --name "$ACR_NAME" --query loginServer --output tsv)"
az aks get-credentials --resource-group "$AKS_RESOURCE_GROUP" --name "$AKS_CLUSTER"
az aks check-acr --resource-group "$AKS_RESOURCE_GROUP" --name "$AKS_CLUSTER" --acr "$ACR_LOGIN_SERVER"
```

Apply the namespace and manifests. The deployment manifest records the image used for this deployment; use `kubectl set image` to switch to a later tag after building it. Wait for the managed certificate and Gateway before checking the HTTPS address:

```sh
kubectl apply -f k8s/namespace.yaml -f k8s/gateway-namespace.yaml
kubectl apply -f k8s/
kubectl set image deployment/iq-radar iq-radar="$ACR_LOGIN_SERVER/iq-radar:$IMAGE_TAG" --namespace radar
kubectl rollout status deployment/iq-radar --namespace radar
kubectl wait --for=condition=Available defaultdomaincertificate.approuting.kubernetes.azure.com/iq-radar-cert --namespace radar-ingress --timeout=5m
kubectl wait --for=condition=Programmed gateway.gateway.networking.k8s.io/iq-radar --namespace radar-ingress --timeout=5m
curl --fail "https://iq-radar.$(az aks approuting defaultdomain show --resource-group "$AKS_RESOURCE_GROUP" --name "$AKS_CLUSTER" --query domainName --output tsv)/"
```

The managed Gateway publishes DNS for the HTTPRoute hostname and presents the trusted TLS certificate. For an existing cluster without the feature enabled, follow the linked Microsoft guide to register the preview feature and enable Application Routing and the managed Gateway API.
The checked-in Gateway and HTTPRoute hostnames target this cluster; for another cluster, replace them with `iq-radar.<domainName>` from `az aks approuting defaultdomain show`.

## Data

The default route data is in [`src/microsoft-iq-radar.json`](src/microsoft-iq-radar.json). Route descriptions include source links and caveats where available. Routes with unknown or unverified status are omitted.
When changing the curated route data, update the visible `Radar data last updated` date and its `datetime` attribute in `src/index.html` to the date of the content change. This date describes the data, not a page load or deployment.
The bundled dataset retains its existing classification keys (`Native GA`, `Configured`, `Preview`, `Announced`); the IQ Radar displays them as `Built in`, `Requires setup`, `Preview`, and `Coming later`. Alternate radar datasets keep their own labels.

## Programmatic Web IQ updates

Use the [Web IQ updater guide](docs/web-iq-radar-updater.md) to gather Web IQ search evidence and generate a reviewed candidate dataset. The updater does not overwrite the curated radar data.
The same guide describes the suspended monthly AKS review CronJob and the credentials, model, and review steps needed before enabling it.
