# AI function

Passes chat requests from signed-in users to your AI gateway, which must speak
the OpenAI chat format. The extension uses it when no API key of your own is set.

## Settings

| Variable         | Meaning                                              |
| ---------------- | ---------------------------------------------------- |
| `AI_GATEWAY_URL` | Base URL, ending `/v1`                               |
| `AI_GATEWAY_KEY` | Its key                                              |
| `AI_MODEL`       | Optional: the model used until one is chosen          |

The chat's model list is the gateway's own `/models`. Without `AI_MODEL` the
first one listed is the default, so set it if that one is not what you want.

It also reads `SUPABASE_URL`, which the local stack provides.

## Running it locally

```sh
npx supabase functions serve --env-file YOUR_ENV_FILE
```

Keep that env file out of Git. Stopping `serve` can leave the stack without its
functions container; `npx supabase stop` then `start` brings it back.

## On the Helm chart

Not tried yet. Edge Runtime is on by default, but the chart has no setting for
your own code. Its Edge Functions guide gives two ways, both replacing whole
lists in the values:

- mount the files from a ConfigMap (`edgeRuntime.pod`), or
- a git-sync sidecar which pulls `supabase/functions` from a branch every five
  minutes, and needs read access to the repo.

Set the variables through `edgeRuntime.config`, taking the key from a Secret
with `valueFrom.secretKeyRef`. Check that `SUPABASE_URL` is set there. The chart
leaves JWT checks off for functions; this one checks the sign-in itself.

```sh
# expect 401: not signed in
curl -i -X POST https://YOUR_HOST/functions/v1/ai -H "apikey: THE_PUBLISHABLE_KEY"
```
