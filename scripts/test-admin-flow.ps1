# Admin flow smoke test (Windows PowerShell): admin login -> add product -> public catalog -> stats.
param(
  [string]$Base = "http://localhost:8080",
  [string]$AdminEmail = "admin@example.com",
  [string]$AdminPassword = "adminpass123"
)
$ErrorActionPreference = "Stop"
$J = @{ "content-type" = "application/json" }

Write-Host "1) make sure an admin exists (bootstrap already created one on first start)"
try {
  Invoke-RestMethod -Method Post "$Base/api/admin/register" -Headers $J -Body (@{ name = "Admin"; email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json) | ConvertTo-Json -Compress
} catch { Write-Host "   (already exists, ok)" }

Write-Host "2) admin login"
$login = Invoke-RestMethod -Method Post "$Base/api/admin/login" -Headers $J -Body (@{ email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json)
if (-not $login.token) { throw "admin login failed" }
$Auth = @{ authorization = "Bearer $($login.token)" }

Write-Host "3) admin adds a product to the catalog"
Invoke-RestMethod -Method Post "$Base/api/admin/products" -Headers ($J + $Auth) -Body (@{ name = "Mechanical Keyboard"; description = "87 keys, red switches"; price = 4999; stock = 25 } | ConvertTo-Json) | ConvertTo-Json -Compress

Write-Host "4) public catalog twice (watch X-Cache: MISS then HIT)"
1..2 | ForEach-Object {
  $r = Invoke-WebRequest -UseBasicParsing "$Base/api/products"
  Write-Host "   X-Cache: $($r.Headers['X-Cache'])"
}

Write-Host "5) dashboard stats (users, orders, payments, products)"
Invoke-RestMethod "$Base/api/admin/stats" -Headers $Auth | ConvertTo-Json -Depth 6

Write-Host "6) admin profile"
Invoke-RestMethod "$Base/api/admin/me" -Headers $Auth | ConvertTo-Json -Compress
Write-Host "Done."
