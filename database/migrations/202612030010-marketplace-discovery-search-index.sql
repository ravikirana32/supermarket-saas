BEGIN;
CREATE TABLE commerce.marketplace_store_search_index(
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 tenant_slug TEXT NOT NULL,
 store_code TEXT NOT NULL,
 store_name TEXT NOT NULL,
 store_type TEXT NOT NULL,
 timezone TEXT NOT NULL,
 currency_code CHAR(3) NOT NULL,
 locale VARCHAR(12) NOT NULL,
 storefront_slug TEXT NOT NULL,
 display_name TEXT NOT NULL,
 tagline TEXT,
 description TEXT,
 primary_color VARCHAR(7) NOT NULL,
 accent_color VARCHAR(7) NOT NULL,
 delivery_enabled BOOLEAN NOT NULL,
 pickup_enabled BOOLEAN NOT NULL,
 minimum_order_minor BIGINT NOT NULL,
 support_email TEXT,
 support_phone TEXT,
 line1 TEXT,
 locality TEXT,
 city TEXT,
 district TEXT,
 state_code CHAR(2),
 postal_code TEXT,
 country_code CHAR(2),
 latitude DOUBLE PRECISION,
 longitude DOUBLE PRECISION,
 featured BOOLEAN NOT NULL DEFAULT false,
 accepting_orders BOOLEAN NOT NULL DEFAULT true,
 category_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 service_cities TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 service_postal_codes TEXT[] NOT NULL DEFAULT ARRAY[]::text[],
 delivery_radius_km NUMERIC(7,2),
 pickup_instructions TEXT,
 delivery_instructions TEXT,
 operating_hours JSONB NOT NULL DEFAULT '[]'::jsonb,
 click_count BIGINT NOT NULL DEFAULT 0 CHECK(click_count>=0),
 last_clicked_at TIMESTAMPTZ,
 refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 search_document TSVECTOR GENERATED ALWAYS AS
  (to_tsvector('simple',concat_ws(' ',display_name,store_name,store_code,tagline,description,city,locality,district,postal_code))) STORED,
 PRIMARY KEY(tenant_id,store_id),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE
);
CREATE INDEX marketplace_store_search_document_gin ON commerce.marketplace_store_search_index USING GIN(search_document);
CREATE INDEX marketplace_store_search_city_idx ON commerce.marketplace_store_search_index(lower(city));
CREATE INDEX marketplace_store_search_state_postal_idx ON commerce.marketplace_store_search_index(state_code,postal_code);
CREATE INDEX marketplace_store_search_type_idx ON commerce.marketplace_store_search_index(store_type);
CREATE INDEX marketplace_store_search_featured_idx ON commerce.marketplace_store_search_index(featured,accepting_orders);
CREATE INDEX marketplace_store_search_categories_gin ON commerce.marketplace_store_search_index USING GIN(category_codes);

CREATE TABLE commerce.marketplace_discovery_daily_metrics(
 tenant_id UUID NOT NULL,
 store_id UUID NOT NULL,
 metric_date DATE NOT NULL,
 impressions BIGINT NOT NULL DEFAULT 0 CHECK(impressions>=0),
 clicks BIGINT NOT NULL DEFAULT 0 CHECK(clicks>=0),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,store_id,metric_date),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE CASCADE
);
ALTER TABLE commerce.marketplace_discovery_daily_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.marketplace_discovery_daily_metrics FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_discovery_daily_metrics_tenant_policy
 ON commerce.marketplace_discovery_daily_metrics
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE INDEX marketplace_discovery_metrics_date_idx
 ON commerce.marketplace_discovery_daily_metrics(tenant_id,store_id,metric_date DESC);

CREATE OR REPLACE FUNCTION commerce.refresh_marketplace_store_search_index(p_tenant_id UUID,p_store_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,commerce,store,tenant
AS $$
BEGIN
 DELETE FROM commerce.marketplace_store_search_index WHERE tenant_id=p_tenant_id AND store_id=p_store_id;
 INSERT INTO commerce.marketplace_store_search_index(
  tenant_id,store_id,tenant_slug,store_code,store_name,store_type,timezone,currency_code,locale,
  storefront_slug,display_name,tagline,description,primary_color,accent_color,delivery_enabled,pickup_enabled,
  minimum_order_minor,support_email,support_phone,line1,locality,city,district,state_code,postal_code,country_code,
  latitude,longitude,featured,accepting_orders,category_codes,service_cities,service_postal_codes,
  delivery_radius_km,pickup_instructions,delivery_instructions,operating_hours
 )
 SELECT sf.tenant_id,s.id,t.slug,s.code,s.name,s.store_type,s.timezone,s.currency_code,s.locale,
  sf.slug,sf.display_name,sf.tagline,sf.description,sf.primary_color,sf.accent_color,sf.delivery_enabled,sf.pickup_enabled,
  sf.minimum_order_minor,sf.support_email,sf.support_phone,a.line1,a.locality,a.city,a.district,a.state_code,a.postal_code,a.country_code,
  a.latitude::float8,a.longitude::float8,COALESCE(dp.featured,false),COALESCE(dp.accepting_orders,true),
  COALESCE(dp.category_codes,ARRAY[]::text[]),COALESCE(dp.service_cities,ARRAY[]::text[]),
  COALESCE(dp.service_postal_codes,ARRAY[]::text[]),dp.delivery_radius_km,dp.pickup_instructions,dp.delivery_instructions,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('weekday',h.weekday,'isClosed',h.is_closed,
   'opensAt',CASE WHEN h.is_closed THEN NULL ELSE to_char(h.opens_at,'HH24:MI') END,
   'closesAt',CASE WHEN h.is_closed THEN NULL ELSE to_char(h.closes_at,'HH24:MI') END) ORDER BY h.weekday)
   FROM store.store_operating_hours h WHERE h.tenant_id=s.tenant_id AND h.store_id=s.id),'[]'::jsonb)
 FROM commerce.storefronts sf
 JOIN store.stores s ON s.id=sf.store_id AND s.tenant_id=sf.tenant_id
 JOIN tenant.tenants t ON t.id=s.tenant_id AND t.status='active'
 LEFT JOIN commerce.store_discovery_profiles dp ON dp.tenant_id=s.tenant_id AND dp.store_id=s.id
 LEFT JOIN LATERAL(SELECT line1,locality,city,district,state_code,postal_code,country_code,latitude,longitude
  FROM store.store_addresses WHERE tenant_id=s.tenant_id AND store_id=s.id AND address_type='registered'
  ORDER BY created_at LIMIT 1)a ON true
 WHERE sf.tenant_id=p_tenant_id AND s.id=p_store_id
  AND sf.status='published' AND s.status='active' AND COALESCE(dp.show_in_marketplace,true)=true;
END $$;

CREATE OR REPLACE FUNCTION commerce.marketplace_store_search_source_trigger()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,commerce,store
AS $$
DECLARE old_tenant UUID; old_store UUID; new_tenant UUID; new_store UUID;
BEGIN
 IF TG_OP<>'INSERT' THEN
  old_tenant:=(to_jsonb(OLD)->>'tenant_id')::uuid;
  old_store:=COALESCE((to_jsonb(OLD)->>'store_id')::uuid,(to_jsonb(OLD)->>'id')::uuid);
  PERFORM commerce.refresh_marketplace_store_search_index(old_tenant,old_store);
 END IF;
 IF TG_OP<>'DELETE' THEN
  new_tenant:=(to_jsonb(NEW)->>'tenant_id')::uuid;
  new_store:=COALESCE((to_jsonb(NEW)->>'store_id')::uuid,(to_jsonb(NEW)->>'id')::uuid);
  IF new_tenant IS NOT NULL AND new_store IS NOT NULL
   AND (TG_OP='INSERT' OR old_tenant IS DISTINCT FROM new_tenant OR old_store IS DISTINCT FROM new_store) THEN
   PERFORM commerce.refresh_marketplace_store_search_index(new_tenant,new_store);
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;

CREATE TRIGGER marketplace_search_storefront_sync AFTER INSERT OR UPDATE OR DELETE ON commerce.storefronts
 FOR EACH ROW EXECUTE FUNCTION commerce.marketplace_store_search_source_trigger();
CREATE TRIGGER marketplace_search_store_sync AFTER INSERT OR UPDATE OR DELETE ON store.stores
 FOR EACH ROW EXECUTE FUNCTION commerce.marketplace_store_search_source_trigger();
CREATE TRIGGER marketplace_search_address_sync AFTER INSERT OR UPDATE OR DELETE ON store.store_addresses
 FOR EACH ROW EXECUTE FUNCTION commerce.marketplace_store_search_source_trigger();
CREATE TRIGGER marketplace_search_profile_sync AFTER INSERT OR UPDATE OR DELETE ON commerce.store_discovery_profiles
 FOR EACH ROW EXECUTE FUNCTION commerce.marketplace_store_search_source_trigger();
CREATE TRIGGER marketplace_search_hours_sync AFTER INSERT OR UPDATE OR DELETE ON store.store_operating_hours
 FOR EACH ROW EXECUTE FUNCTION commerce.marketplace_store_search_source_trigger();

CREATE OR REPLACE FUNCTION commerce.record_marketplace_discovery_metrics(p_tenant_id UUID,p_store_ids UUID[],p_metric TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,commerce,store
AS $$
BEGIN
 IF p_metric NOT IN ('impression','click') THEN RAISE EXCEPTION 'INVALID_DISCOVERY_METRIC'; END IF;
 INSERT INTO commerce.marketplace_discovery_daily_metrics(tenant_id,store_id,metric_date,impressions,clicks)
 SELECT p_tenant_id,x,CURRENT_DATE,CASE WHEN p_metric='impression' THEN 1 ELSE 0 END,
  CASE WHEN p_metric='click' THEN 1 ELSE 0 END
 FROM unnest(p_store_ids) x
 JOIN commerce.marketplace_store_search_index i ON i.tenant_id=p_tenant_id AND i.store_id=x
 ON CONFLICT(tenant_id,store_id,metric_date) DO UPDATE SET
  impressions=commerce.marketplace_discovery_daily_metrics.impressions+EXCLUDED.impressions,
  clicks=commerce.marketplace_discovery_daily_metrics.clicks+EXCLUDED.clicks,updated_at=now();
 IF p_metric='click' THEN
  UPDATE commerce.marketplace_store_search_index i SET click_count=i.click_count+1,last_clicked_at=now()
  WHERE i.tenant_id=p_tenant_id AND i.store_id=ANY(p_store_ids);
 END IF;
END $$;

DO $$
DECLARE r RECORD;
BEGIN
 FOR r IN SELECT DISTINCT tenant_id,store_id FROM commerce.storefronts LOOP
  PERFORM commerce.refresh_marketplace_store_search_index(r.tenant_id,r.store_id);
 END LOOP;
END $$;
COMMIT;
