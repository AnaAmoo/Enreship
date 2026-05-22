$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $here

Write-Host "==> npm install"
npm install

Write-Host "==> prisma generate"
npx prisma generate

Write-Host "==> prisma db push"
npx prisma db push --accept-data-loss

Write-Host "==> seed"
npm run db:seed

Write-Host "==> dev (http://localhost:3000)"
npm run dev
