import { DataTypes, Model, Sequelize, InferAttributes, InferCreationAttributes, CreationOptional } from "sequelize";

export class Tenant extends Model<InferAttributes<Tenant>, InferCreationAttributes<Tenant>> {
  declare id: CreationOptional<string>; declare slug: string; declare name: string;
  declare status: "active" | "suspended" | "closed";
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class Organization extends Model<InferAttributes<Organization>, InferCreationAttributes<Organization>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare name: string;
  declare legalName: string | null; declare status: "active" | "inactive" | "archived"; declare archivedAt: Date | null; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class TenantMembership extends Model<InferAttributes<TenantMembership>, InferCreationAttributes<TenantMembership>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare userId: string;
  declare status: "active" | "invited" | "suspended"; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class OrganizationMember extends Model<InferAttributes<OrganizationMember>, InferCreationAttributes<OrganizationMember>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare organizationId: string; declare userId: string;
  declare status: "invited" | "active" | "suspended"; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class TenantRole extends Model<InferAttributes<TenantRole>, InferCreationAttributes<TenantRole>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare userId: string; declare roleId: string;
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}

export function initializeTenancyModels(sequelize: Sequelize): void {
  const common = { sequelize, underscored: true, timestamps: true };
  Tenant.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(180), allowNull: false },
    status: { type: DataTypes.ENUM("active", "suspended", "closed"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "Tenant", tableName: "tenants", schema: "tenant" });
  Organization.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    name: { type: DataTypes.STRING(180), allowNull: false },
    legalName: { type: DataTypes.STRING(220), allowNull: true, field: "legal_name" },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "active" },
    archivedAt: { type: DataTypes.DATE, allowNull: true, field: "archived_at" }
  }, { ...common, modelName: "Organization", tableName: "organizations", schema: "organization" });
  TenantMembership.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    status: { type: DataTypes.ENUM("active", "invited", "suspended"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "TenantMembership", tableName: "tenant_memberships", schema: "tenant" });
  OrganizationMember.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    organizationId: { type: DataTypes.UUID, allowNull: false, field: "organization_id" },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "OrganizationMember", tableName: "organization_members", schema: "organization" });
  TenantRole.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" }
  }, { ...common, modelName: "TenantRole", tableName: "tenant_roles", schema: "tenant" });
}
