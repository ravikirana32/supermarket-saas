import { DataTypes, Model, Sequelize, InferAttributes, InferCreationAttributes, CreationOptional } from "sequelize";

export class ProductCategory extends Model<InferAttributes<ProductCategory>, InferCreationAttributes<ProductCategory>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare parentId: string | null;
  declare code: string; declare name: string; declare description: string | null; declare status: "active" | "archived";
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class Brand extends Model<InferAttributes<Brand>, InferCreationAttributes<Brand>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare code: string;
  declare name: string; declare status: "active" | "archived"; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class UnitOfMeasure extends Model<InferAttributes<UnitOfMeasure>, InferCreationAttributes<UnitOfMeasure>> {
  declare id: CreationOptional<string>; declare code: string; declare name: string; declare symbol: string;
  declare precision: number; declare status: "active" | "archived"; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class Product extends Model<InferAttributes<Product>, InferCreationAttributes<Product>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare categoryId: string | null;
  declare brandId: string | null; declare baseUomId: string; declare name: string; declare description: string | null;
  declare productType: "standard" | "weighted" | "bundle" | "service"; declare status: "draft" | "active" | "archived";
  declare taxCode: string | null; declare isPerishable: boolean; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class ProductVariant extends Model<InferAttributes<ProductVariant>, InferCreationAttributes<ProductVariant>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare productId: string;
  declare sku: string; declare barcode: string | null; declare variantName: string | null;
  declare attributes: Record<string, unknown>; declare uomId: string; declare status: "active" | "archived";
  declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class TenantAssortment extends Model<InferAttributes<TenantAssortment>, InferCreationAttributes<TenantAssortment>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare productId: string;
  declare isEnabled: boolean; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class StoreAssortment extends Model<InferAttributes<StoreAssortment>, InferCreationAttributes<StoreAssortment>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare storeId: string; declare productId: string;
  declare isEnabled: boolean; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}
export class ProductMedia extends Model<InferAttributes<ProductMedia>, InferCreationAttributes<ProductMedia>> {
  declare id: CreationOptional<string>; declare tenantId: string; declare productId: string;
  declare objectKey: string; declare mimeType: string; declare fileSizeBytes: number;
  declare altText: string | null; declare sortOrder: number; declare createdAt: CreationOptional<Date>; declare updatedAt: CreationOptional<Date>;
}

export function initializeCatalogueModels(sequelize: Sequelize): void {
  const common = { sequelize, underscored: true, timestamps: true };
  ProductCategory.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    parentId: { type: DataTypes.UUID, allowNull: true, field: "parent_id" },
    code: { type: DataTypes.STRING(60), allowNull: false },
    name: { type: DataTypes.STRING(160), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.ENUM("active","archived"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "ProductCategory", tableName: "product_categories", schema: "catalogue" });
  Brand.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    code: { type: DataTypes.STRING(60), allowNull: false },
    name: { type: DataTypes.STRING(160), allowNull: false },
    status: { type: DataTypes.ENUM("active","archived"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "Brand", tableName: "brands", schema: "catalogue" });
  UnitOfMeasure.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(24), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(80), allowNull: false },
    symbol: { type: DataTypes.STRING(16), allowNull: false },
    precision: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
    status: { type: DataTypes.ENUM("active","archived"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "UnitOfMeasure", tableName: "units_of_measure", schema: "catalogue" });
  Product.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    categoryId: { type: DataTypes.UUID, allowNull: true, field: "category_id" },
    brandId: { type: DataTypes.UUID, allowNull: true, field: "brand_id" },
    baseUomId: { type: DataTypes.UUID, allowNull: false, field: "base_uom_id" },
    name: { type: DataTypes.STRING(220), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    productType: { type: DataTypes.ENUM("standard","weighted","bundle","service"), allowNull: false, field: "product_type" },
    status: { type: DataTypes.ENUM("draft","active","archived"), allowNull: false, defaultValue: "draft" },
    taxCode: { type: DataTypes.STRING(32), allowNull: true, field: "tax_code" },
    isPerishable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: "is_perishable" }
  }, { ...common, modelName: "Product", tableName: "products", schema: "catalogue" });
  ProductVariant.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    productId: { type: DataTypes.UUID, allowNull: false, field: "product_id" },
    sku: { type: DataTypes.STRING(80), allowNull: false },
    barcode: { type: DataTypes.STRING(80), allowNull: true },
    variantName: { type: DataTypes.STRING(160), allowNull: true, field: "variant_name" },
    attributes: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    uomId: { type: DataTypes.UUID, allowNull: false, field: "uom_id" },
    status: { type: DataTypes.ENUM("active","archived"), allowNull: false, defaultValue: "active" }
  }, { ...common, modelName: "ProductVariant", tableName: "product_variants", schema: "catalogue" });
  TenantAssortment.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    productId: { type: DataTypes.UUID, allowNull: false, field: "product_id" },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_enabled" }
  }, { ...common, modelName: "TenantAssortment", tableName: "tenant_assortments", schema: "catalogue" });
  StoreAssortment.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    storeId: { type: DataTypes.UUID, allowNull: false, field: "store_id" },
    productId: { type: DataTypes.UUID, allowNull: false, field: "product_id" },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true, field: "is_enabled" }
  }, { ...common, modelName: "StoreAssortment", tableName: "store_assortments", schema: "catalogue" });
  ProductMedia.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    tenantId: { type: DataTypes.UUID, allowNull: false, field: "tenant_id" },
    productId: { type: DataTypes.UUID, allowNull: false, field: "product_id" },
    objectKey: { type: DataTypes.STRING(500), allowNull: false, field: "object_key" },
    mimeType: { type: DataTypes.STRING(100), allowNull: false, field: "mime_type" },
    fileSizeBytes: { type: DataTypes.BIGINT, allowNull: false, field: "file_size_bytes" },
    altText: { type: DataTypes.STRING(240), allowNull: true, field: "alt_text" },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, field: "sort_order" }
  }, { ...common, modelName: "ProductMedia", tableName: "product_media", schema: "catalogue" });
}
