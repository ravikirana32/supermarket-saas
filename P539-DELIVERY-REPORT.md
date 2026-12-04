# P539 Delivery Report

Added optional JPEG/PNG evidence to exchange replacement delivery proof. Upload parsing enforces content signatures and a 600 KiB limit; SHA-256 is stored and verified on retrieval. Customers can retrieve their own proof image through a private/no-store endpoint.

Regression contract authored, not executed. Database/RLS, image upload/retrieval, build and browser acceptance remain owner-deferred. Guest proof remains open. GAP-211 remains PARTIAL.
