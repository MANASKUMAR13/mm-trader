# Security Specification — MM TRADER Business Management System

## 1. Data Invariants
1. Every document in `products`, `stockLogs`, `expenses`, `bills`, `bills/{billId}/items`, `bills/{billId}/labourEntries`, and `workspaceSettings` must have an `ownerId` matching `request.auth.uid` on creation and immutable across updates.
2. Only authenticated users with verified emails (`request.auth.token.email_verified == true`) may read or write any data.
3. `Product.quantity`, `Product.purchasePrice`, `Product.sellingPrice`, and `Product.minStockAlert` must be non-negative numbers (`>= 0`).
4. `StockLog` entries can only be created for an existing product (`exists(...)` or `existsAfter(...)`) owned by the same user, and cannot be updated or deleted once recorded.
5. `Bill` documents and their `items` / `labourEntries` subcollections are immutable trade records once created (only owner/admin can read; subcollection creation enforces `getAfter(/databases/$(database)/documents/bills/$(billId)).data.ownerId == request.auth.uid` for atomic batch creation).
6. All string fields enforce bounded `.size()` limits and regex ID checks (`isValidId`).
7. All `createdAt` / `updatedAt` timestamps must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read/write**: `request.auth == null` reading `/products` or creating `/bills`.
2. **Unverified email**: `request.auth.token.email_verified == false` attempting to create a product or spoof admin email `muskalone247@gmail.com`.
3. **Cross-tenant read/list**: User B querying `/bills` or reading `/expenses/{id}` owned by User A.
4. **Identity spoofing**: User B creating a product with `ownerId: "userA"`.
5. **Shadow field injection**: Creating `/products/{id}` with extra ghost field `isVerified: true` or `adminOverride: true`.
6. **Negative stock / price poisoning**: Updating `/products/{id}` with `quantity: -5` or `sellingPrice: -100`.
7. **Orphaned stock log**: Creating `/stockLogs/{id}` pointing to non-existent `productId: "missing_id"`.
8. **Orphaned bill item**: Creating `/bills/{billId}/items/{itemId}` when `/bills/{billId}` does not exist or belongs to another user.
9. **Oversized ID poisoning**: Writing to `/products/{1500-char-junk-id}` or injecting 1MB string into `customerName`.
10. **Immutable field tampering**: Updating `createdAt` or `ownerId` on an existing `/products/{id}`.
11. **Client timestamp forgery**: Creating `/bills/{id}` with a backdated `createdAt` not equal to `request.time`.
12. **Bill tampering**: Attempting to update or delete a finalized `/bills/{id}` or `/bills/{id}/items/{itemId}` as a non-admin user.
