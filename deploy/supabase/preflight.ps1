param(
  [string]$Namespace = "memex",
  [string]$Kubectl = "C:\Users\Admin\AppData\Roaming\Lens\binaries\kubectl\1.26\kubectl.exe",
  [string]$KubeConfig = "C:\Users\Admin\AppData\Roaming\Lens\kubeconfigs\988c864f-e141-4aae-8e75-d527708689f4-pasted-kubeconfig.yaml"
)

$ErrorActionPreference = "Stop"
$env:KUBECONFIG = $KubeConfig

if (!(Test-Path $Kubectl)) {
  throw "kubectl was not found at $Kubectl"
}

& $Kubectl version --client --output=yaml | Out-Host
& $Kubectl get namespace $Namespace | Out-Host
& $Kubectl -n $Namespace get postgresql.acid.zalan.do memex-db | Out-Host
& $Kubectl -n $Namespace get service memex-db | Out-Host
& $Kubectl get storageclass ceph-filesystem | Out-Host

Write-Host "Preflight passed for the basic cluster prerequisites."
Write-Host "This does not yet prove Supabase database compatibility or CephFS xattrs."

