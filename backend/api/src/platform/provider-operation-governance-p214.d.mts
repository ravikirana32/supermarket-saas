export type P214ProviderAction = "provider.read" | "provider.write" | "provider.delete";
export type P214ProviderOperationExecutor = <T>(action: P214ProviderAction, operation: (context: { operationId: string; tenantId: string; providerCode: string; actorId: string; action: P214ProviderAction }) => Promise<T>) => Promise<T>;
export function createProviderOperationExecutor(input: { tenantId: string; providerCode: string; actorId: string; endpoint: string }): P214ProviderOperationExecutor;
