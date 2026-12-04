# P569 Delivery Report

Delivered server-bounded return-line selection in Customer Mobile exchange requests. The app now loads returnable lines from the existing authenticated/guest API, hides exhausted lines, defaults to remaining quantity and blocks invalid or over-remaining quantities before sending the multi-line exchange request.

Regression contract authored, not executed. TypeScript/build, authenticated/guest API, concurrent reservation and mobile device acceptance remain owner-deferred. GAP-211 remains PARTIAL.
