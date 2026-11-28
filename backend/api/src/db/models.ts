import {
  DataTypes, Model, Sequelize, InferAttributes, InferCreationAttributes,
  CreationOptional
} from "sequelize";

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<string>;
  declare email: string | null;
  declare phone: string | null;
  declare passwordHash: string;
  declare displayName: string | null;
  declare status: CreationOptional<"active" | "disabled" | "locked">;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class UserSession extends Model<InferAttributes<UserSession>, InferCreationAttributes<UserSession>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare refreshTokenHash: string;
  declare expiresAt: Date;
  declare revokedAt: Date | null;
  declare mfaVerifiedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class Role extends Model<InferAttributes<Role>, InferCreationAttributes<Role>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class Permission extends Model<InferAttributes<Permission>, InferCreationAttributes<Permission>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class UserRole extends Model<InferAttributes<UserRole>, InferCreationAttributes<UserRole>> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare roleId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}
export class RolePermission extends Model<InferAttributes<RolePermission>, InferCreationAttributes<RolePermission>> {
  declare id: CreationOptional<string>;
  declare roleId: string;
  declare permissionId: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initializeModels(sequelize: Sequelize): void {
  const common = { underscored: true, timestamps: true };
  User.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: { type: DataTypes.STRING(320), allowNull: true, unique: true, validate: { isEmail: true } },
    phone: { type: DataTypes.STRING(32), allowNull: true, unique: true },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false, field: "password_hash" },
    displayName: { type: DataTypes.STRING(180), allowNull: true, field: "display_name" },
    status: { type: DataTypes.ENUM("active", "disabled", "locked"), allowNull: false, defaultValue: "active" }
  }, { sequelize, modelName: "User", tableName: "users", schema: "identity", ...common,
       validate: { emailOrPhonePresent(this: User) { if (!this.email && !this.phone) throw new Error("Email or phone is required"); } } });
  UserSession.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    refreshTokenHash: { type: DataTypes.STRING(64), allowNull: false, field: "refresh_token_hash" },
    expiresAt: { type: DataTypes.DATE, allowNull: false, field: "expires_at" },
    revokedAt: { type: DataTypes.DATE, allowNull: true, field: "revoked_at" },
    mfaVerifiedAt: { type: DataTypes.DATE, allowNull: true, field: "mfa_verified_at" }
  }, { sequelize, modelName: "UserSession", tableName: "user_sessions", schema: "identity", ...common });
  Role.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(150), allowNull: false }
  }, { sequelize, modelName: "Role", tableName: "roles", schema: "identity", ...common });
  Permission.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: true }
  }, { sequelize, modelName: "Permission", tableName: "permissions", schema: "identity", ...common });
  UserRole.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, field: "user_id" },
    roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" }
  }, { sequelize, modelName: "UserRole", tableName: "user_roles", schema: "identity", ...common });
  RolePermission.init({
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    roleId: { type: DataTypes.UUID, allowNull: false, field: "role_id" },
    permissionId: { type: DataTypes.UUID, allowNull: false, field: "permission_id" }
  }, { sequelize, modelName: "RolePermission", tableName: "role_permissions", schema: "identity", ...common });

  UserSession.belongsTo(User, { foreignKey: "userId", as: "user" });
  User.hasMany(UserSession, { foreignKey: "userId", as: "sessions" });
  UserRole.belongsTo(User, { foreignKey: "userId" });
  UserRole.belongsTo(Role, { foreignKey: "roleId" });
  RolePermission.belongsTo(Role, { foreignKey: "roleId" });
  RolePermission.belongsTo(Permission, { foreignKey: "permissionId" });
}
