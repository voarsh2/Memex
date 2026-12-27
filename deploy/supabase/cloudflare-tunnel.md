# Cloudflare Tunnel

No Kubernetes Ingress or cert-manager is required.

The initial public hostname is `memex.hosttweb.com`.

Configure the Cloudflare Tunnel origin to:

```text
http://supabase-project-envoy.memex.svc.cluster.local:8000
```

The exact service and port can be confirmed after rendering/installing the
chart:

```powershell
kubectl -n memex get svc -l app.kubernetes.io/instance=supabase-project
```

The origin should be HTTP and should point to Envoy, not directly to Auth,
REST, Storage, or Realtime. The public hostname must be HTTPS and must match
`project.publicUrl`, `GOTRUE_SITE_URL`, and `GOTRUE_URI_ALLOW_LIST`.

Verify a real WebSocket subscription through the public hostname. A successful
HTTP health check alone does not prove that Realtime works.

