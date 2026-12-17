# End-to-end smoke test for the shop flow (Windows PowerShell):
# admin adds a product -> user registers/logs in -> cart -> checkout from cart -> async payment -> final status.
param(
  [string]$Base = "http://localhost:8080",
  [string]$AdminEmail = "admin@example.com",
  [string]$AdminPassword = "adminpass123"
)
$ErrorActionPreference = "Stop"
$J = @{ "content-type" = "application/json" }
$Email = "user$(-join ((97..122) | Get-Random -Count 8))@example.com"

Write-Host "1) admin adds a product to the catalog"
$adminLogin = Invoke-RestMethod -Method Post "$Base/api/admin/login" -Headers $J -Body (@{ email = $AdminEmail; password = $AdminPassword } | ConvertTo-Json)
$AdminAuth = @{ authorization = "Bearer $($adminLogin.token)" }
$product = Invoke-RestMethod -Method Post "$Base/api/admin/products" -Headers ($J + $AdminAuth) -Body (@{ name = "Keyboard"; description = "test product"; price = 1499.5; stock = 50 } | ConvertTo-Json)
Write-Host "   product $($product.id) created"

Write-Host "2) register + login user $Email"
Invoke-RestMethod -Method Post "$Base/api/users/register" -Headers $J -Body (@{ name = "Suraj"; email = $Email; password = "password123" } | ConvertTo-Json) | ConvertTo-Json -Compress
$login = Invoke-RestMethod -Method Post "$Base/api/users/login" -Headers $J -Body (@{ email = $Email; password = "password123" } | ConvertTo-Json)
$Auth = @{ authorization = "Bearer $($login.token)" }

Write-Host "3) profile twice (watch X-Cache: MISS then HIT)"
1..2 | ForEach-Object {
  $r = Invoke-WebRequest -UseBasicParsing "$Base/api/users/me" -Headers $Auth
  Write-Host "   X-Cache: $($r.Headers['X-Cache'])"
}

Write-Host "4) public catalog shows the product"
(Invoke-RestMethod "$Base/api/products") | ConvertTo-Json -Depth 4

Write-Host "5) add the product to the cart, then read the cart back"
Invoke-RestMethod -Method Post "$Base/api/users/me/cart/items" -Headers ($J + $Auth) -Body (@{ productId = $product.id; name = "Keyboard"; price = 1499.5; qty = 1 } | ConvertTo-Json) | Out-Null
Invoke-RestMethod "$Base/api/users/me/cart" -Headers $Auth | ConvertTo-Json -Depth 4

Write-Host "6) checkout: place the order from the cart"
$resp = Invoke-RestMethod -Method Post "$Base/api/orders/from-cart" -Headers ($J + $Auth)
$resp | ConvertTo-Json -Depth 6
if (-not $resp.orderId) { throw "checkout failed" }

Write-Host "7) cart is empty after a successful checkout"
Invoke-RestMethod "$Base/api/users/me/cart" -Headers $Auth | ConvertTo-Json -Depth 4

Write-Host "8) wait for worker to process the payment"
$status = "PENDING"
foreach ($i in 1..15) {
  $o = Invoke-RestMethod "$Base/api/orders/$($resp.orderId)" -Headers $Auth
  $status = $o.status
  Write-Host "   order status: $status"
  if ($status -ne "PENDING") { break }
  Start-Sleep -Seconds 1
}

Write-Host "9) payment record"
Invoke-RestMethod "$Base/api/payments?orderId=$($resp.orderId)" -Headers $Auth | ConvertTo-Json -Depth 4
Write-Host "Done. Final order status: $status"
