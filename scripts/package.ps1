param([switch]$UseExistingExport)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot/..").Path
$stage = Join-Path $root "release/build-$([Guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Path $stage -Force | Out-Null
function Assert-CommandSuccess {
  if ($LASTEXITCODE -ne 0) { throw "Build command failed ($LASTEXITCODE)" }
}
Push-Location $root
try {
  if (-not $UseExistingExport) {
    $env:NEXT_PUBLIC_KR_HOSTED = '1'
    $env:NEXT_TELEMETRY_DISABLED = '1'
    # Next.js exports reuse .next internally, so build outside the running demo.
    $scratch = Join-Path $root "frontend/.export-$([Guid]::NewGuid().ToString('N'))"
    New-Item -ItemType Directory -Path $scratch | Out-Null
    Copy-Item -LiteralPath frontend/src,frontend/public,frontend/package.json,frontend/next.config.mjs,frontend/postcss.config.mjs,frontend/tailwind.config.js,frontend/jsconfig.json -Destination $scratch -Recurse
    Push-Location $scratch
    try { node ../node_modules/next/dist/bin/next build --webpack } finally { Pop-Location }
    Assert-CommandSuccess
    $export = Join-Path $scratch '.next-hosted'
  } else {
    $export = Join-Path $root 'frontend/.next-hosted'
  }
  if (!(Test-Path "$export/board.html")) { throw 'Missing website export' }
  Copy-Item -LiteralPath $export -Destination "$stage/web" -Recurse
  Copy-Item -LiteralPath template.yaml,infra/hosting.yaml,infra/regional-hosting.yaml,scripts/deploy.sh -Destination $stage
  foreach ($file in 'template.yaml','hosting.yaml','regional-hosting.yaml','deploy.sh') {
    $path = Join-Path $stage $file
    [IO.File]::WriteAllText($path,[IO.File]::ReadAllText($path).Replace("`r`n","`n"),[Text.UTF8Encoding]::new($false))
  }
  tar.exe -a -cf "$stage/backend.zip" -C backend handlers shared package.json package-lock.json node_modules
  Assert-CommandSuccess
  $hashes = foreach ($name in 'backend.zip','template.yaml','hosting.yaml','regional-hosting.yaml','deploy.sh') {
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath "$stage/$name").Hash.ToLowerInvariant()
    "$hash  $name"
  }
  [IO.File]::WriteAllText("$stage/manifest.sha256",($hashes -join "`n")+"`n",[Text.UTF8Encoding]::new($false))
  tar.exe -a -cf "$stage/kampusrath.zip" -C $stage web backend.zip manifest.sha256 deploy.sh template.yaml hosting.yaml regional-hosting.yaml
  Assert-CommandSuccess
  Copy-Item -LiteralPath "$stage/kampusrath.zip" -Destination "$root/release/kampusrath.zip" -Force
  Get-FileHash -LiteralPath "$root/release/kampusrath.zip" -Algorithm SHA256
} finally {
  Remove-Item Env:NEXT_PUBLIC_KR_HOSTED -ErrorAction SilentlyContinue
  Pop-Location
}
