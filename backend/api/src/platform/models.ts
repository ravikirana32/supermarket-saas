import { DataTypes, Model, Sequelize, InferAttributes, InferCreationAttributes, CreationOptional } from "sequelize";

export class SubscriptionPlan extends Model<InferAttributes<SubscriptionPlan>, InferCreationAttributes<SubscriptionPlan>> {
  declare id: CreationOptional<string>;
  declare code: string; declare name: string; declare description: string | null;
  declare billingInterval: "monthly" | "yearly"; declare currencyCode: string;
  declare priceMinor: number; declare isActive: boolean; declare entitlements: Record<string, unknown>;
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class TenantSubscription extends Model<InferAttributes<TenantSubscription>, InferCreationAttributes<TenantSubscription>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare planId: string;
  declare status: "trialing" | "active" | "past_due" | "suspended" | "cancelled";
  declare startsAt: Date; declare currentPeriodStart: Date; declare currentPeriodEnd: Date;
  declare cancelledAt: Date | null; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class PlatformRole extends Model<InferAttributes<PlatformRole>, InferCreationAttributes<PlatformRole>> {
  declare id: CreationOptional<string>; declare userId: string; declare roleId: string;
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class AuditEvent extends Model<InferAttributes<AuditEvent>, InferCreationAttributes<AuditEvent>> {
  declare id: CreationOptional<string>; declare actorUserId: string | null; declare tenantId: string | null;
  declare eventType: string; declare entityType: string | null; declare entityId: string | null;
  declare requestId: string | null; declare ipAddress: string | null; declare metadata: Record<string, unknown>;
  declare createdAt: CreationOptional<Date>;
}
export function initializePlatformModels(sequelize: Sequelize): void {
  const common = { sequelize, underscored: true, timestamps: true };
  SubscriptionPlan.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(120), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    billingInterval: { type: DataTypes.ENUM("monthly","yearly"), allowNull: false, field: "billing_interval" },
    currencyCode: { type: DataTypes.STRING(3), allowNull: false, field: "currency_code" },
    priceMinor: { type: DataTypes.BIGINT, allowNull: false, field: "price_minor" },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_active" },
    entitlements: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
  }, { ...common, modelName: "SubscriptionPlan", tableName: "subscription_plans", schema: "platform" });
  TenantSubscription.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    planId: { type: DataTypes.UUID, allowNull: false, field: "plan_id" },
    status: { type: DataTypes.ENUM("trialing","active","past_due","suspended","cancelled"), allowNull: false },
    startsAt: { type: DataTypes.DATE, allowNull: false, field: "starts_at" },
    currentPeriodStart: { type: DataTypes.DATE, allowNull: false, field: "current_period_start" },
    currentPeriodEnd: { type: DataTypes.DATE, allowNull: false, field: "current_period_end" },
    cancelledAt: { type: DataTypes.DATE, allowNull: true, field: "cancelled_at" }
  }, { ...common, modelName: "TenantSubscription", tableName: "tenant_subscriptions", schema: "platform" });
  PlatformRole.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" }
  }, { ...common, modelName: "PlatformRole", tableName: "platform_roles", schema: "platform" });
  AuditEvent.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    actorUserId: { type: DataTypes.UUID, allowNull: true, field: "actor_user_id" },
    tenantId: { type: DataTypes.UUID, allowNull: true, field: "tenant_id" },
    eventType: { type: DataTypes.STRING(150), allowNull: false, field: "event_type" },
    entityType: { type: DataTypes.STRING(120), allowNull: true, field: "entity_type" },
    entityId: { type: DataTypes.UUID, allowNull: true, field: "entity_id" },
    requestId: { type: DataTypes.STRING(100), allowNull: true, field: "request_id" },
    ipAddress: { type: DataTypes.STRING(64), allowNull: true, field: "ip_address" },
    metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
  }, { ...common, modelName: "AuditEvent", tableName: "audit_events", schema: "platform", createdAt: "createdAt", updatedAt: false });
}
