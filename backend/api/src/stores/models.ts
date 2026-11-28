import { DataTypes, Model, Sequelize, InferAttributes, InferCreationAttributes, CreationOptional } from "sequelize";

export type StoreStatus = "active" | "inactive" | "suspended" | "closed";
export type StoreType = "supermarket" | "convenience" | "dark_store" | "warehouse" | "distribution_center";

export class Store extends Model<InferAttributes<Store>, InferCreationAttributes<Store>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare organizationId: string;
  declare code: string;
  declare name: string;
  declare storeType: StoreType;
  declare status: StoreStatus;
  declare timezone: string;
  declare currencyCode: string;
  declare locale: string;
  declare gstin: string | null;
  declare email: string | null;
  declare phone: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class StoreAddress extends Model<InferAttributes<StoreAddress>, InferCreationAttributes<StoreAddress>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare storeId: string;
  declare addressType: "billing" | "shipping" | "registered";
  declare line1: string;
  declare line2: string | null;
  declare locality: string | null;
  declare city: string;
  declare district: string | null;
  declare stateCode: string;
  declare postalCode: string;
  declare countryCode: string;
  declare latitude: number | null;
  declare longitude: number | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class StoreOperatingHour extends Model<InferAttributes<StoreOperatingHour>, InferCreationAttributes<StoreOperatingHour>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare storeId: string;
  declare weekday: number;
  declare isClosed: boolean;
  declare opensAt: string | null;
  declare closesAt: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class StoreMembership extends Model<InferAttributes<StoreMembership>, InferCreationAttributes<StoreMembership>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare storeId: string;
  declare userId: string;
  declare status: "active" | "suspended";
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class StoreRole extends Model<InferAttributes<StoreRole>, InferCreationAttributes<StoreRole>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare storeId: string;
  declare userId: string;
  declare roleId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class Warehouse extends Model<InferAttributes<Warehouse>, InferCreationAttributes<Warehouse>> {
  declare id: CreationOptional<string>;
  declare tenantId: string;
  declare organizationId: string;
  declare storeId: string | null;
  declare code: string;
  declare name: string;
  declare status: "active" | "inactive";
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initializeStoreModels(sequelize: Sequelize): void {
  const common = { sequelize, underscored: true, timestamps: true };
  Store.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
    code: { type: DataTypes.STRING(40), allowNull: false },
    name: { type: DataTypes.STRING(180), allowNull: false },
    storeType: { type: DataTypes.ENUM("supermarket","convenience","dark_store","warehouse","distribution_center"), allowNull: false, field: "store_type" },
    status: { type: DataTypes.ENUM("active","inactive","suspended","closed"), allowNull: false, defaultValue: "active" },
    timezone: { type: DataTypes.STRING(80), allowNull: false, defaultValue: "Asia/Kolkata" },
    currencyCode: { type: DataTypes.STRING(3), allowNull: false, defaultValue: "INR", field: "currency_code" },
    locale: { type: DataTypes.STRING(12), allowNull: false, defaultValue: "en-IN" },
    gstin: { type: DataTypes.STRING(15), allowNull: true },
    email: { type: DataTypes.STRING(320), allowNull: true },
    phone: { type: DataTypes.STRING(32), allowNull: true }
  }, { ...common, modelName: "Store", tableName: "stores", schema: "store", indexes: [
    { unique: true, fields: ["tenant_id","code"] }, { fields: ["tenant_id","organization_id","status"] }
  ]});
  StoreAddress.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    storeId: { type: DataTypes.UUID, allowNull: false, field: "store_id" },
    addressType: { type: DataTypes.ENUM("billing","shipping","registered"), allowNull: false, field: "address_type" },
    line1: { type: DataTypes.STRING(180), allowNull: false },
    line2: { type: DataTypes.STRING(180), allowNull: true },
    locality: { type: DataTypes.STRING(120), allowNull: true },
    city: { type: DataTypes.STRING(100), allowNull: false },
    district: { type: DataTypes.STRING(100), allowNull: true },
    stateCode: { type: DataTypes.STRING(2), allowNull: false, field: "state_code" },
    postalCode: { type: DataTypes.STRING(12), allowNull: false, field: "postal_code" },
    countryCode: { type: DataTypes.STRING(2), allowNull: false, defaultValue: "IN", field: "country_code" },
    latitude: { type: DataTypes.DECIMAL(10,7), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(10,7), allowNull: true }
  }, { ...common, modelName: "StoreAddress", tableName: "store_addresses", schema: "store" });
  StoreOperatingHour.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    storeId: { type: DataTypes.UUID, allowNull: false, field: "store_id" },
    weekday: { type: DataTypes.SMALLINT, allowNull: false },
    isClosed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_closed" },
    opensAt: { type: DataTypes.TIME, allowNull: true, field: "opens_at" },
    closesAt: { type: DataTypes.TIME, allowNull: true, field: "closes_at" }
  }, { ...common, modelName: "StoreOperatingHour", tableName: "store_operating_hours", schema: "store" });
  StoreMembership.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    storeId: { type: DataTypes.UUID, allowNull: false, field: "store_id" },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    status: { type: DataTypes.ENUM("active","suspended"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "StoreMembership", tableName: "store_memberships", schema: "store" });
  StoreRole.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    storeId: { type: DataTypes.UUID, allowNull: false, field: "store_id" },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" }
  }, { ...common, modelName: "StoreRole", tableName: "store_roles", schema: "store" });
  Warehouse.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
    storeId: { type: DataTypes.UUID, allowNull: true, field: "store_id" },
    code: { type: DataTypes.STRING(40), allowNull: false },
    name: { type: DataTypes.STRING(180), allowNull: false },
    status: { type: DataTypes.ENUM("active","inactive"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "Warehouse", tableName: "warehouses", schema: "store" });
}
