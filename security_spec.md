# Security Specification — SAMA Studio

## Data Invariants
1. Products (`/products/{productId}`) are readable by all visitors, but may only be created, updated, or deleted by verified admins (`email_verified == true` and bootstrapped admin email or `/admins/{uid}` document).
2. Orders (`/orders/{orderId}`) contain PII (`customerName`, `phone`, `address`). Reads and list queries are strictly restricted to the owning `ownerId` or a verified admin.
3. Order creation requires authenticated, email-verified callers, `ownerId == request.auth.uid`, valid `orderNumber` pattern, bounded `items` array (`1..30`), valid `paymentMethod`, initial `status` of `'pending_payment'` or `'preparing'` (for COD), and server timestamps (`request.time`).
4. Order updates by admins are allowed with full schema validation and immutable `ownerId`, `orderNumber`, and `createdAt`. Customers cannot alter order totals, payment status, or terminal orders (`delivered`, `cancelled`), and may only cancel their own `pending_payment` order.
5. Client writes to `/admins/{adminUid}` are strictly denied.
6. Document IDs must match `^[a-zA-Z0-9_\\-]+$` and stay within 128 characters.

## Dirty Dozen Adversarial Payloads
1. **Unauthenticated Product Creation**: `POST /products/p1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Product**: Create product with extra `isVerified: true` field -> `PERMISSION_DENIED`.
3. **Email Spoofing Admin**: Admin email `pszwer33@gmail.com` with `email_verified: false` attempting product delete -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Order**: User A creates order with `ownerId: "user-b"` -> `PERMISSION_DENIED`.
5. **Cross-User Order Read**: User A reads/lists User B's order containing PII -> `PERMISSION_DENIED`.
6. **Status Shortcutting on Order Create**: Customer creates order directly with `status: "paid"` or `"delivered"` -> `PERMISSION_DENIED`.
7. **Terminal State Overwrite**: Customer attempts to modify an order whose status is `"delivered"` -> `PERMISSION_DENIED`.
8. **Forged Timestamp**: Create product or order with client-supplied past/future `createdAt` -> `PERMISSION_DENIED`.
9. **Oversized String / Resource Poisoning**: Product description > 1000 chars or document ID > 128 chars -> `PERMISSION_DENIED`.
10. **Oversized Array Payload**: Order with 35 line items (`items.size() > 30`) -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update product setting `price: -50` or `price: "free"` -> `PERMISSION_DENIED`.
12. **Self-Assigned Admin Escalation**: Regular user writes `/admins/{ownUid}` -> `PERMISSION_DENIED`.
