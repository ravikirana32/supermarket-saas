# P784 Delivery Report

Fixed a delivery checkout SQL defect: slot quote blackout/special-hours/recurring-holiday checks referenced `st.timezone` without joining the store alias. The query now joins the tenant-matched store row and preserves existing slot capacity and calendar checks.

Source contract authored, not executed. PostgreSQL, timezone/DST, build, API and browser acceptance remain owner-deferred. GAP-178 remains PARTIAL.
