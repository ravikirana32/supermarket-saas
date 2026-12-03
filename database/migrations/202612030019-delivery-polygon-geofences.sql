BEGIN;
ALTER TABLE delivery.service_zones ADD COLUMN polygon_geojson JSONB;
ALTER TABLE delivery.service_zones ADD CONSTRAINT service_zones_polygon_geojson_check
 CHECK(polygon_geojson IS NULL OR (
  jsonb_typeof(polygon_geojson)='object' AND polygon_geojson->>'type'='Polygon'
  AND jsonb_typeof(polygon_geojson->'coordinates')='array'
  AND jsonb_array_length(polygon_geojson->'coordinates')>=1
 ));
CREATE INDEX service_zones_polygon_present_idx ON delivery.service_zones(tenant_id,store_id)
 WHERE polygon_geojson IS NOT NULL AND enabled=true;
COMMIT;